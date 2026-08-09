import io
import math
import cv2
import numpy as np
import mediapipe as mp
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision

app = FastAPI(title="FitCheck ML Service")

# Allows the mobile app (running on a different port/origin) to call this
# service directly from the browser. Wide open for development — tighten
# this to specific origins before any real deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load the pose landmark model once at startup, not per-request — this
# model load is the slow part, so we don't want to repeat it on every call.
MODEL_PATH = "pose_landmarker.task"

base_options = mp_python.BaseOptions(model_asset_path=MODEL_PATH)
options = mp_vision.PoseLandmarkerOptions(
    base_options=base_options,
    running_mode=mp_vision.RunningMode.IMAGE,
    num_poses=1,  # we only ever expect one person per photo
    min_pose_detection_confidence=0.65,
    min_pose_presence_confidence=0.65,
    output_segmentation_masks=True,  # needed to measure torso width for bust/waist
)
landmarker = mp_vision.PoseLandmarker.create_from_options(options)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/detect-landmarks")
async def detect_landmarks(image: UploadFile = File(...)):
    """
    FE-2.1: Body landmark detection.
    Accepts a full-body photo, returns 33 body landmark coordinates.
    Each landmark has x, y (normalized 0.0-1.0 relative to image size),
    z (relative depth), and visibility (confidence this point is visible).
    """
    if not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await image.read()
    np_array = np.frombuffer(contents, np.uint8)
    cv_image = cv2.imdecode(np_array, cv2.IMREAD_COLOR)

    if cv_image is None:
        raise HTTPException(status_code=400, detail="Could not decode image")

    # MediaPipe expects RGB; OpenCV decodes as BGR by default.
    rgb_image = cv2.cvtColor(cv_image, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_image)

    result = landmarker.detect(mp_image)

    if not result.pose_landmarks:
        raise HTTPException(
            status_code=422,
            detail="No person detected in the image. Please ensure the full body is visible.",
        )

    # result.pose_landmarks is a list of poses; we take the first (only)
    # detected person, per num_poses=1 above.
    landmarks = result.pose_landmarks[0]

    if not has_confident_person(landmarks):
        raise HTTPException(
            status_code=422,
            detail="No person clearly detected in the image. Please make sure you are standing in frame, well-lit, facing the camera.",
        )

    landmark_data = [
        {
            "index": i,
            "x": lm.x,
            "y": lm.y,
            "z": lm.z,
            "visibility": lm.visibility,
        }
        for i, lm in enumerate(landmarks)
    ]

    return {
        "image_width": cv_image.shape[1],
        "image_height": cv_image.shape[0],
        "landmarks": landmark_data,
    }


# Real-world A4 paper dimensions in centimeters — this is the fixed,
# known reference our pixel-to-cm scale factor is calculated against.
A4_WIDTH_CM = 21.0
A4_HEIGHT_CM = 29.7
A4_ASPECT_RATIO = A4_WIDTH_CM / A4_HEIGHT_CM  # ~0.707


def find_a4_sheet(cv_image):
    """
    FE-2.3: Scale calibration.
    Looks for a bright, rectangular, four-cornered region roughly matching
    A4 paper's aspect ratio (portrait or landscape orientation). Returns
    the sheet's pixel width/height and its four corner points, or None if
    nothing convincing was found.
    """
    gray = cv2.cvtColor(cv_image, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 150)
    edges = cv2.dilate(edges, None, iterations=2)

    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    image_area = cv_image.shape[0] * cv_image.shape[1]
    best_candidate = None
    best_score = float("inf")  # lower = better match to A4's aspect ratio

    for contour in contours:
        area = cv2.contourArea(contour)
        # Ignore contours that are too small to plausibly be a full sheet
        # of paper in frame, or so large they're probably the whole image.
        if area < image_area * 0.02 or area > image_area * 0.9:
            continue

        perimeter = cv2.arcLength(contour, True)
        approx = cv2.approxPolyDP(contour, 0.02 * perimeter, True)

        # A4 paper should approximate a four-sided polygon.
        if len(approx) != 4:
            continue

        rect = cv2.minAreaRect(contour)
        (rect_w, rect_h) = rect[1]
        if rect_w == 0 or rect_h == 0:
            continue

        # Compare against A4's ratio in both orientations (portrait/landscape).
        measured_ratio = min(rect_w, rect_h) / max(rect_w, rect_h)
        score = abs(measured_ratio - A4_ASPECT_RATIO)

        if score < best_score:
            best_score = score
            best_candidate = {
                "corners": approx.reshape(4, 2).tolist(),
                "width_px": max(rect_w, rect_h),
                "height_px": min(rect_w, rect_h),
            }

    # A somewhat forgiving threshold — real photos rarely give a perfect
    # aspect-ratio match due to camera angle/perspective distortion.
    if best_candidate is None or best_score > 0.15:
        return None

    return best_candidate


@app.post("/calibrate-scale")
async def calibrate_scale(image: UploadFile = File(...)):
    """
    FE-2.3: Scale calibration.
    Detects an A4 sheet in the photo and returns the pixel-to-centimeter
    conversion factor, derived from A4's known real-world dimensions.
    """
    if not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await image.read()
    np_array = np.frombuffer(contents, np.uint8)
    cv_image = cv2.imdecode(np_array, cv2.IMREAD_COLOR)

    if cv_image is None:
        raise HTTPException(status_code=400, detail="Could not decode image")

    sheet = find_a4_sheet(cv_image)

    if sheet is None:
        raise HTTPException(
            status_code=422,
            detail="Could not detect an A4 sheet in the photo. Please place a plain A4 sheet fully in frame, well-lit and unobstructed, then retake the photo.",
        )

    # Use the longer (29.7cm) side for the scale factor — it's the larger
    # pixel measurement, so it's slightly less sensitive to small pixel
    # errors than using the shorter side would be.
    cm_per_pixel = A4_HEIGHT_CM / sheet["width_px"]

    return {
        "detected": True,
        "cm_per_pixel": cm_per_pixel,
        "sheet_width_px": sheet["width_px"],
        "sheet_height_px": sheet["height_px"],
        "corners": sheet["corners"],
    }


# Standard MediaPipe BlazePose landmark indices we need.
LM_NOSE = 0
LM_LEFT_SHOULDER, LM_RIGHT_SHOULDER = 11, 12
LM_LEFT_HIP, LM_RIGHT_HIP = 23, 24
LM_LEFT_ANKLE, LM_RIGHT_ANKLE = 27, 28

# The specific landmarks our measurement math actually depends on. If
# these aren't confidently visible, MediaPipe likely locked onto
# something that isn't really a person (background clutter, a poster,
# shadows, etc.) — its detection confidence score alone isn't a strict
# enough gate for that on its own.
KEY_MEASUREMENT_LANDMARKS = [
    LM_NOSE, LM_LEFT_SHOULDER, LM_RIGHT_SHOULDER,
    LM_LEFT_HIP, LM_RIGHT_HIP, LM_LEFT_ANKLE, LM_RIGHT_ANKLE,
]
MIN_KEY_LANDMARK_VISIBILITY = 0.6


def has_confident_person(landmarks):
    """
    Returns False if the landmarks we actually rely on for measurements
    aren't visible with reasonable confidence — used to reject false
    positives on photos with no real person in frame.
    """
    visibilities = [landmarks[i].visibility for i in KEY_MEASUREMENT_LANDMARKS]
    average_visibility = sum(visibilities) / len(visibilities)
    return average_visibility >= MIN_KEY_LANDMARK_VISIBILITY

# FE-2.4: plausible ranges (in cm) used to flag likely-bad estimates and
# prompt a re-capture, per the scope document's own example (bust 70-130cm).
PLAUSIBLE_RANGES_CM = {
    "height": (140, 210),
    "shoulder_width": (30, 55),
    "hip_width": (25, 55),
    "bust_circumference": (70, 130),
    "waist_circumference": (55, 120),
}


def row_person_width_px(mask_np, y, image_width):
    """
    Given a segmentation mask and a target row (y pixel coordinate),
    returns how many pixels wide the detected person is at that row —
    used as a proxy for torso width at bust/waist height.
    """
    y = max(0, min(mask_np.shape[0] - 1, y))
    row = mask_np[y, :]
    person_pixels = np.where(row > 0.5)[0]

    if len(person_pixels) == 0:
        return None

    return int(person_pixels.max() - person_pixels.min())


def ellipse_circumference_cm(width_cm, depth_ratio=0.75):
    """
    Approximates torso circumference from its measured front-facing width
    using Ramanujan's ellipse circumference formula, assuming the body's
    front-to-back depth is roughly `depth_ratio` of its width — a common
    simplifying assumption in single-camera body measurement, NOT a
    precise measurement. This constant is a documented approximation and
    should ideally be validated/tuned against real labeled data (e.g. the
    project's own Pakistan-sourced measurement dataset) rather than trusted
    as-is for production accuracy.
    """
    a = width_cm / 2
    b = (width_cm * depth_ratio) / 2
    h = ((a - b) ** 2) / ((a + b) ** 2)
    return math.pi * (a + b) * (1 + (3 * h) / (10 + math.sqrt(4 - 3 * h)))


def bmi_adjusted_depth_ratio(height_cm, weight_kg):
    """
    Adjusts the torso depth-to-width ratio based on BMI instead of using
    a flat constant for every body type. Baseline 0.75 is centered around
    a "normal" BMI (~22); the ratio increases for higher BMI (proportionally
    more torso depth relative to width) and decreases for lower BMI.

    This is a heuristic adjustment, not a clinically validated formula —
    it's a reasonable improvement over a single fixed constant, but should
    be tuned against real measurement data (per the project's own data
    collection plan) rather than trusted as precise.
    """
    height_m = height_cm / 100
    bmi = weight_kg / (height_m ** 2)
    ratio = 0.75 + (bmi - 22) * 0.01
    return max(0.65, min(0.95, ratio))  # clamp to a sane range


@app.post("/estimate-measurements")
async def estimate_measurements(
    image: UploadFile = File(...),
    height_cm: float = Form(170.0),
    weight_kg: float = Form(None),
):
    """
    FE-2.2: Measurement estimation, using the user's known height as the
    scale reference instead of an A4 sheet — simpler capture flow, no
    physical prop needed. The user enters their height once; every other
    measurement is derived proportionally from that.

    Requires a full-body, front-facing photo with the whole body visible
    (head to feet) so the nose-to-ankle pixel distance can be measured
    against the known height.
    """
    if not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    if height_cm < 100 or height_cm > 230:
        raise HTTPException(status_code=400, detail="Please provide a realistic height in centimeters (100-230).")

    depth_ratio = 0.75  # fallback default if weight isn't provided
    if weight_kg is not None:
        if weight_kg < 30 or weight_kg > 200:
            raise HTTPException(status_code=400, detail="Please provide a realistic weight in kilograms (30-200).")
        depth_ratio = bmi_adjusted_depth_ratio(height_cm, weight_kg)

    contents = await image.read()
    np_array = np.frombuffer(contents, np.uint8)
    cv_image = cv2.imdecode(np_array, cv2.IMREAD_COLOR)

    if cv_image is None:
        raise HTTPException(status_code=400, detail="Could not decode image")

    # --- Pose + segmentation (FE-2.1, feeding FE-2.2) ---
    rgb_image = cv2.cvtColor(cv_image, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_image)
    result = landmarker.detect(mp_image)

    if not result.pose_landmarks:
        raise HTTPException(
            status_code=422,
            detail="No person detected in the image. Please ensure the full body is visible.",
        )

    landmarks = result.pose_landmarks[0]
    img_h, img_w = cv_image.shape[0], cv_image.shape[1]

    if not has_confident_person(landmarks):
        raise HTTPException(
            status_code=422,
            detail="No person clearly detected in the image. Please make sure you are standing in frame, well-lit, facing the camera.",
        )

    def px(landmark_index):
        lm = landmarks[landmark_index]
        return (lm.x * img_w, lm.y * img_h)

    def pixel_distance(idx_a, idx_b):
        ax, ay = px(idx_a)
        bx, by = px(idx_b)
        return math.hypot(bx - ax, by - ay)

    # --- Scale calibration (FE-2.3), now derived from user-provided
    # height instead of a physical reference object ---
    _, nose_y = px(LM_NOSE)
    _, left_ankle_y = px(LM_LEFT_ANKLE)
    _, right_ankle_y = px(LM_RIGHT_ANKLE)
    ankle_y = (left_ankle_y + right_ankle_y) / 2
    nose_to_ankle_px = ankle_y - nose_y

    if nose_to_ankle_px <= 0:
        raise HTTPException(
            status_code=422,
            detail="Could not measure body span in the photo. Please make sure your full body, head to feet, is visible and you are standing upright facing the camera.",
        )

    # The user's real height corresponds to nose-to-ankle plus a small
    # allowance for the head-top-to-nose gap MediaPipe doesn't give us a
    # landmark for. ~12% of total height is a reasonable average
    # approximation for that head-top offset.
    effective_height_px = nose_to_ankle_px / 0.88
    cm_per_pixel = height_cm / effective_height_px

    # --- Shoulder width & hip width: direct landmark-to-landmark distance ---
    shoulder_width_cm = pixel_distance(LM_LEFT_SHOULDER, LM_RIGHT_SHOULDER) * cm_per_pixel
    hip_width_cm = pixel_distance(LM_LEFT_HIP, LM_RIGHT_HIP) * cm_per_pixel

    # --- Bust & waist: segmentation-mask width sampling ---
    bust_circumference_cm = None
    waist_circumference_cm = None

    if result.segmentation_masks:
        mask_np = result.segmentation_masks[0].numpy_view()

        _, left_shoulder_y = px(LM_LEFT_SHOULDER)
        _, right_shoulder_y = px(LM_RIGHT_SHOULDER)
        shoulder_y = (left_shoulder_y + right_shoulder_y) / 2

        _, left_hip_y = px(LM_LEFT_HIP)
        _, right_hip_y = px(LM_RIGHT_HIP)
        hip_y = (left_hip_y + right_hip_y) / 2

        torso_span = hip_y - shoulder_y
        bust_y = int(shoulder_y + 0.30 * torso_span)
        waist_y = int(shoulder_y + 0.65 * torso_span)

        bust_width_px = row_person_width_px(mask_np, bust_y, img_w)
        waist_width_px = row_person_width_px(mask_np, waist_y, img_w)

        if bust_width_px:
            bust_circumference_cm = ellipse_circumference_cm(bust_width_px * cm_per_pixel, depth_ratio)
        if waist_width_px:
            waist_circumference_cm = ellipse_circumference_cm(waist_width_px * cm_per_pixel, depth_ratio)

    measurements = {
        "height": round(height_cm, 1),  # echoes back what the user entered
        "shoulder_width": round(shoulder_width_cm, 1),
        "hip_width": round(hip_width_cm, 1),
        "bust_circumference": round(bust_circumference_cm, 1) if bust_circumference_cm else None,
        "waist_circumference": round(waist_circumference_cm, 1) if waist_circumference_cm else None,
    }

    # --- FE-2.4: plausibility validation ---
    flags = {}
    for key, value in measurements.items():
        if key == "height":
            continue  # user-provided, not estimated — nothing to flag
        if value is None:
            flags[key] = "could_not_estimate"
            continue
        low, high = PLAUSIBLE_RANGES_CM[key]
        if value < low or value > high:
            flags[key] = f"out_of_plausible_range ({low}-{high}cm expected)"

    return {
        "measurements": measurements,
        "flags": flags,
        "needs_recapture": len(flags) > 0,
        "notes": (
            "height is the value you entered, used as the scale reference. "
            "shoulder_width and hip_width are direct landmark measurements. "
            "bust_circumference and waist_circumference are estimated from silhouette "
            "width using an elliptical depth approximation" +
            (", adjusted using your BMI" if weight_kg is not None else " with a default depth assumption (no weight provided)") +
            " — treat as indicative, not clinically precise."
        ),
    }