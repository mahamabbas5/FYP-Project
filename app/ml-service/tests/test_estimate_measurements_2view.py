from types import SimpleNamespace

import cv2
import numpy as np
import pytest
from fastapi import HTTPException


IMAGE_HEIGHT = 1000
IMAGE_WIDTH = 500
FRONT_BYTES = b"controlled-front-image"
SIDE_BYTES = b"controlled-side-image"


def make_landmarks(service, visibility=0.95):
    landmarks = [
        SimpleNamespace(x=0.5, y=0.5, z=0.0, visibility=visibility)
        for _ in range(33)
    ]
    landmarks[service.LM_NOSE].y = 0.1
    landmarks[service.LM_NOSE].x = 0.5
    landmarks[service.LM_LEFT_SHOULDER].x = 0.33
    landmarks[service.LM_LEFT_SHOULDER].y = 0.3
    landmarks[service.LM_RIGHT_SHOULDER].x = 0.67
    landmarks[service.LM_RIGHT_SHOULDER].y = 0.3
    landmarks[service.LM_LEFT_HIP].x = 0.43
    landmarks[service.LM_LEFT_HIP].y = 0.6
    landmarks[service.LM_RIGHT_HIP].x = 0.57
    landmarks[service.LM_RIGHT_HIP].y = 0.6
    landmarks[service.LM_LEFT_ANKLE].x = 0.45
    landmarks[service.LM_LEFT_ANKLE].y = 0.9
    landmarks[service.LM_RIGHT_ANKLE].x = 0.55
    landmarks[service.LM_RIGHT_ANKLE].y = 0.9

    landmarks[service.LM_LEFT_EYE].x = 0.4
    landmarks[service.LM_LEFT_EYE].y = 0.19
    landmarks[service.LM_RIGHT_EYE].x = 0.6
    landmarks[service.LM_RIGHT_EYE].y = 0.19
    landmarks[service.LM_LEFT_EAR].x = 0.35
    landmarks[service.LM_LEFT_EAR].y = 0.21
    landmarks[service.LM_RIGHT_EAR].x = 0.65
    landmarks[service.LM_RIGHT_EAR].y = 0.21
    landmarks[service.LM_MOUTH_LEFT].x = 0.46
    landmarks[service.LM_MOUTH_LEFT].y = 0.25
    landmarks[service.LM_MOUTH_RIGHT].x = 0.54
    landmarks[service.LM_MOUTH_RIGHT].y = 0.25
    return landmarks


def make_mask(start_x, end_x):
    mask = np.zeros((IMAGE_HEIGHT, IMAGE_WIDTH), dtype=np.float32)
    mask[:, start_x:end_x] = 1.0
    return mask


def make_result(landmarks, mask=None, segmentation=True):
    segmentation_masks = None
    if segmentation:
        segmentation_masks = [
            SimpleNamespace(numpy_view=lambda: mask)
        ]
    return SimpleNamespace(
        pose_landmarks=[landmarks],
        segmentation_masks=segmentation_masks,
    )


def install_pipeline(
    monkeypatch,
    service,
    *,
    front_landmarks=None,
    side_landmarks=None,
    front_mask=None,
    side_mask=None,
    front_segmentation=True,
    side_segmentation=True,
):
    front_landmarks = front_landmarks or make_landmarks(service, 0.9)
    side_landmarks = side_landmarks or make_landmarks(service, 0.8)
    front_mask = front_mask if front_mask is not None else make_mask(165, 335)
    side_mask = side_mask if side_mask is not None else make_mask(200, 301)
    images = {
        "front": np.full((IMAGE_HEIGHT, IMAGE_WIDTH, 3), 145, dtype=np.uint8),
        "side": np.full((IMAGE_HEIGHT, IMAGE_WIDTH, 3), 145, dtype=np.uint8),
    }
    results = {
        "front": make_result(front_landmarks, front_mask, front_segmentation),
        "side": make_result(side_landmarks, side_mask, side_segmentation),
    }

    def fake_decode_and_detect(_contents, label):
        return images[label], results[label], (
            front_landmarks if label == "front" else side_landmarks
        )

    monkeypatch.setattr(service, "decode_and_detect", fake_decode_and_detect)
    return images, results


def image_files(front=FRONT_BYTES, side=SIDE_BYTES):
    return {
        "front_image": ("front.jpg", front, "image/jpeg"),
        "side_image": ("side.jpg", side, "image/jpeg"),
    }


def post_estimate(client, *, height=170, weight=None, files=None):
    data = {"height_cm": str(height)}
    if weight is not None:
        data["weight_kg"] = str(weight)
    return client.post(
        "/estimate-measurements-2view",
        files=files or image_files(),
        data=data,
    )


def encode_test_image():
    image = np.zeros((IMAGE_HEIGHT, IMAGE_WIDTH, 3), dtype=np.uint8)
    success, encoded = cv2.imencode(".jpg", image)
    assert success
    return encoded.tobytes()


def install_detector(monkeypatch, service, *results):
    pending = iter(results)
    monkeypatch.setattr(
        service,
        "landmarker",
        SimpleNamespace(detect=lambda _image: next(pending)),
    )


def test_health_endpoint(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_success_response_contains_rounded_measurements_and_quality_score(
    client, ml_service, monkeypatch
):
    install_pipeline(monkeypatch, ml_service)

    response = post_estimate(client, height=170.06)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "measurements",
        "body_shape",
        "skin_tone",
        "quality_score",
        "flags",
        "needs_recapture",
        "notes",
    }
    assert body["measurements"] == {
        "height": 170.1,
        "shoulder_width": 31.8,
        "hip_width": 31.6,
        "bust_circumference": 80.3,
        "waist_circumference": 80.3,
        "hip_circumference": 80.3,
    }
    assert body["quality_score"] == 80.0
    assert body["body_shape"] == "Apple"
    assert body["skin_tone"]["tone_category"] == "Medium"
    assert body["flags"] == {}
    assert body["needs_recapture"] is False


@pytest.mark.parametrize(
    ("files", "data"),
    [
        (
            {"side_image": ("side.jpg", SIDE_BYTES, "image/jpeg")},
            {"height_cm": "170"},
        ),
        (
            {"front_image": ("front.jpg", FRONT_BYTES, "image/jpeg")},
            {"height_cm": "170"},
        ),
        (image_files(), {}),
    ],
)
def test_required_uploads_and_height_are_validated(client, files, data):
    response = client.post(
        "/estimate-measurements-2view",
        files=files,
        data=data,
    )

    assert response.status_code == 422


@pytest.mark.parametrize(
    ("field", "expected_detail"),
    [
        ("front_image", "The front file must be an image."),
        ("side_image", "The side file must be an image."),
    ],
)
def test_non_image_upload_is_rejected(client, field, expected_detail):
    files = image_files()
    files[field] = ("photo.txt", b"not an image", "text/plain")

    response = post_estimate(client, files=files)

    assert response.status_code == 400
    assert response.json()["detail"] == expected_detail


@pytest.mark.parametrize("height", [100, 230])
def test_height_bounds_are_inclusive(client, ml_service, monkeypatch, height):
    install_pipeline(monkeypatch, ml_service)

    response = post_estimate(client, height=height)

    assert response.status_code == 200
    assert response.json()["measurements"]["height"] == float(height)


@pytest.mark.parametrize("height", [99.9, 230.1])
def test_height_outside_bounds_is_rejected(client, height):
    response = post_estimate(client, height=height)

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Please provide a realistic height in centimeters (100-230)."
    )


@pytest.mark.parametrize("weight", [30, 200])
def test_weight_bounds_are_inclusive(client, ml_service, monkeypatch, weight):
    install_pipeline(monkeypatch, ml_service)

    response = post_estimate(client, weight=weight)

    assert response.status_code == 200


@pytest.mark.parametrize("weight", [29.9, 200.1])
def test_weight_outside_bounds_is_rejected(client, weight):
    response = post_estimate(client, weight=weight)

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Please provide a realistic weight in kilograms (30-200)."
    )


def test_invalid_image_bytes_return_bad_request(client, ml_service):
    response = post_estimate(
        client,
        files=image_files(front=b"not an encoded image"),
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Could not decode the front photo."


def test_side_image_processing_error_is_returned(client, ml_service, monkeypatch):
    install_pipeline(monkeypatch, ml_service)
    decode_and_detect = ml_service.decode_and_detect

    def fail_side_decode(_contents, label):
        if label == "side":
            raise HTTPException(status_code=422, detail="Controlled side image failure")
        return decode_and_detect(_contents, label)

    monkeypatch.setattr(ml_service, "decode_and_detect", fail_side_decode)

    response = post_estimate(client)

    assert response.status_code == 422
    assert response.json()["detail"] == "Controlled side image failure"


@pytest.mark.parametrize(
    ("result", "expected_detail"),
    [
        (
            SimpleNamespace(pose_landmarks=[], segmentation_masks=None),
            "No person detected in the front photo. Keep your full body visible.",
        ),
        (
            None,
            "Person/pose is unclear in the front photo. Improve lighting and keep your full body visible.",
        ),
    ],
)
def test_no_pose_and_low_confidence_are_rejected(
    client, ml_service, monkeypatch, result, expected_detail
):
    if result is None:
        landmarks = make_landmarks(ml_service, 0.2)
        result = make_result(landmarks)
    install_detector(monkeypatch, ml_service, result)

    response = post_estimate(client, files=image_files(
        front=encode_test_image(),
        side=encode_test_image(),
    ))

    assert response.status_code == 422
    assert response.json()["detail"] == expected_detail


def test_unclear_head_landmark_is_rejected(client, ml_service, monkeypatch):
    landmarks = make_landmarks(ml_service)
    landmarks[ml_service.LM_NOSE].visibility = 0.4
    install_detector(
        monkeypatch,
        ml_service,
        make_result(landmarks),
        make_result(make_landmarks(ml_service)),
    )

    response = post_estimate(client, files=image_files(
        front=encode_test_image(),
        side=encode_test_image(),
    ))

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "The head is not clear in the front photo. Retake it with your full body in frame."
    )


def test_unclear_shoulder_or_hip_landmarks_are_rejected(
    client, ml_service, monkeypatch
):
    landmarks = make_landmarks(ml_service)
    landmarks[ml_service.LM_LEFT_SHOULDER].visibility = 0.4
    install_detector(
        monkeypatch,
        ml_service,
        make_result(landmarks),
        make_result(make_landmarks(ml_service)),
    )

    response = post_estimate(client, files=image_files(
        front=encode_test_image(),
        side=encode_test_image(),
    ))

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Shoulders or hips are unclear in the front photo. Retake it."
    )


def test_missing_segmentation_is_rejected(client, ml_service, monkeypatch):
    landmarks = make_landmarks(ml_service)
    install_detector(
        monkeypatch,
        ml_service,
        make_result(landmarks, segmentation=False),
        make_result(make_landmarks(ml_service), segmentation=False),
    )

    response = post_estimate(client, files=image_files(
        front=encode_test_image(),
        side=encode_test_image(),
    ))

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Could not segment the body in both photos. Retake them against a clear background."
    )


def test_missing_measurements_are_flagged_and_require_recapture(
    client, ml_service, monkeypatch
):
    install_pipeline(
        monkeypatch,
        ml_service,
        front_mask=np.zeros((IMAGE_HEIGHT, IMAGE_WIDTH), dtype=np.float32),
        side_mask=np.zeros((IMAGE_HEIGHT, IMAGE_WIDTH), dtype=np.float32),
    )

    response = post_estimate(client)

    assert response.status_code == 200
    body = response.json()
    assert body["measurements"]["hip_width"] is None
    assert body["measurements"]["bust_circumference"] is None
    assert body["flags"] == {
        "hip_width": "could_not_estimate",
        "bust_circumference": "could_not_estimate",
        "waist_circumference": "could_not_estimate",
        "hip_circumference": "could_not_estimate",
    }
    assert body["needs_recapture"] is True


def test_out_of_range_measurements_are_flagged_and_require_recapture(
    client, ml_service, monkeypatch
):
    install_pipeline(
        monkeypatch,
        ml_service,
        front_mask=make_mask(1, IMAGE_WIDTH - 1),
        side_mask=make_mask(1, IMAGE_WIDTH - 1),
    )

    response = post_estimate(client)

    assert response.status_code == 200
    body = response.json()
    assert body["flags"]["hip_width"] == (
        "out_of_plausible_range (25-55cm expected)"
    )
    assert body["flags"]["bust_circumference"] == (
        "out_of_plausible_range (70-130cm expected)"
    )
    assert body["needs_recapture"] is True


def test_skin_tone_is_sampled_from_pose_landmarks(client, ml_service, monkeypatch):
    install_pipeline(monkeypatch, ml_service)

    response = post_estimate(client)

    assert response.status_code == 200
    skin_tone = response.json()["skin_tone"]
    assert skin_tone["tone_category"] == "Medium"
    assert skin_tone["sampled_color_bgr"] == [145.0, 145.0, 145.0]


def test_skin_tone_falls_back_to_face_region(client, ml_service, monkeypatch):
    install_pipeline(monkeypatch, ml_service)
    monkeypatch.setattr(
        ml_service,
        "sample_skin_tone_from_pose",
        lambda *_args: None,
    )

    class FakeFaceCascade:
        def empty(self):
            return False

        def detectMultiScale(self, *_args, **_kwargs):
            return [(10, 10, 80, 80)]

    monkeypatch.setattr(
        ml_service.cv2,
        "CascadeClassifier",
        lambda _path: FakeFaceCascade(),
    )

    response = post_estimate(client)

    assert response.status_code == 200
    skin_tone = response.json()["skin_tone"]
    assert skin_tone["tone_category"] == "Medium"
    assert skin_tone["sampled_color_bgr"] == [145.0, 145.0, 145.0]
    assert "face-region" in skin_tone["notes"]


def test_skin_tone_is_null_when_pose_and_face_sampling_fail(
    client, ml_service, monkeypatch
):
    install_pipeline(monkeypatch, ml_service)
    monkeypatch.setattr(
        ml_service,
        "sample_skin_tone_from_pose",
        lambda *_args: None,
    )

    class NoFaceCascade:
        def empty(self):
            return False

        def detectMultiScale(self, *_args, **_kwargs):
            return []

    monkeypatch.setattr(
        ml_service.cv2,
        "CascadeClassifier",
        lambda _path: NoFaceCascade(),
    )

    response = post_estimate(client)

    assert response.status_code == 200
    assert response.json()["skin_tone"] is None


@pytest.mark.parametrize(
    ("make_landmarks_fn", "expected"),
    [
        (lambda service: make_landmarks(service, 0.6), True),
        (lambda service: make_landmarks(service, 0.59), False),
    ],
)
def test_confident_person_uses_average_key_landmark_visibility(
    ml_service, make_landmarks_fn, expected
):
    assert ml_service.has_confident_person(make_landmarks_fn(ml_service)) is expected


def test_body_scale_uses_head_to_ankle_span(ml_service):
    landmarks = make_landmarks(ml_service)

    scale = ml_service.body_scale_from_height(landmarks, IMAGE_HEIGHT, 170, "front")

    assert scale == pytest.approx(170 / (800 / 0.88))


@pytest.mark.parametrize(
    ("landmark_index", "label"),
    [
        ("LM_NOSE", "head"),
        ("LM_LEFT_ANKLE", "left ankle"),
        ("LM_RIGHT_ANKLE", "right ankle"),
    ],
)
def test_body_scale_rejects_unclear_head_or_ankle(
    ml_service, landmark_index, label
):
    landmarks = make_landmarks(ml_service)
    landmarks[getattr(ml_service, landmark_index)].visibility = 0.49

    with pytest.raises(HTTPException, match=label):
        ml_service.body_scale_from_height(landmarks, IMAGE_HEIGHT, 170, "front")


def test_body_scale_rejects_non_positive_head_to_ankle_span(ml_service):
    landmarks = make_landmarks(ml_service)
    landmarks[ml_service.LM_NOSE].y = 0.5
    landmarks[ml_service.LM_LEFT_ANKLE].y = 0.4
    landmarks[ml_service.LM_RIGHT_ANKLE].y = 0.4

    with pytest.raises(HTTPException, match="Could not scale the front photo"):
        ml_service.body_scale_from_height(landmarks, IMAGE_HEIGHT, 170, "front")


def test_torso_level_rows_calculates_bust_waist_and_hip(ml_service):
    levels = ml_service.torso_level_rows(make_landmarks(ml_service), IMAGE_HEIGHT)

    assert levels == {"bust": 390.0, "waist": 495.0, "hip": 600.0}


def test_torso_level_rows_rejects_inverted_torso(ml_service):
    landmarks = make_landmarks(ml_service)
    landmarks[ml_service.LM_LEFT_HIP].y = 0.2
    landmarks[ml_service.LM_RIGHT_HIP].y = 0.2

    with pytest.raises(HTTPException, match="Could not locate the torso"):
        ml_service.torso_level_rows(landmarks, IMAGE_HEIGHT)


def test_silhouette_width_clamps_rows_and_returns_width(ml_service):
    mask = np.zeros((3, 5), dtype=np.float32)
    mask[1, [1, 3]] = 1.0
    mask[2, [0, 1, 2]] = 1.0

    assert ml_service.silhouette_width_at(mask, 1) == 2.0
    assert ml_service.silhouette_width_at(mask, -1) is None
    assert ml_service.silhouette_width_at(mask, 20) == 2.0


@pytest.mark.parametrize(
    ("width", "depth"),
    [(None, 2), (2, None), (0, 2), (-1, 2), (2, 0), (2, -1)],
)
def test_ellipse_circumference_rejects_missing_or_non_positive_diameters(
    ml_service, width, depth
):
    assert ml_service.ellipse_circumference_from_diameters(width, depth) is None


def test_ellipse_circumference_for_equal_diameters_is_circle(ml_service):
    assert ml_service.ellipse_circumference_from_diameters(10, 10) == pytest.approx(
        np.pi * 10
    )
    assert ml_service.ellipse_circumference_from_diameters(10, 5) == pytest.approx(
        ml_service.ellipse_circumference_from_diameters(5, 10)
    )


@pytest.mark.parametrize(
    ("shoulder", "bust", "waist", "hip", "expected"),
    [
        (40, 100, 80, 100, "Hourglass"),
        (40, 90, 80, 100, "Pear"),
        (40, 100, 96, 92, "Apple"),
        (40, 110, 80, 90, "Inverted Triangle"),
        (40, 100, 92, 100, "Rectangle"),
        (None, 100, 92, 100, "Rectangle"),
    ],
)
def test_body_shape_classifies_measurements(
    ml_service, shoulder, bust, waist, hip, expected
):
    assert ml_service.classify_body_shape(shoulder, bust, waist, hip) == expected


@pytest.mark.parametrize(
    ("bust", "waist", "hip"),
    [(None, 80, 100), (100, None, 100), (100, 80, None)],
)
def test_body_shape_requires_bust_waist_and_hip(
    ml_service, bust, waist, hip
):
    assert ml_service.classify_body_shape(40, bust, waist, hip) is None


@pytest.mark.parametrize(
    ("lightness", "expected"),
    [
        (200, "Fair"),
        (174.999999, "Medium"),
        (175, "Light Medium"),
        (175.000001, "Light Medium"),
        (145, "Medium"),
        (110, "Tan Deep"),
        (109, "Deep"),
    ],
)
def test_skin_tone_classification_boundaries(ml_service, lightness, expected):
    category, _ = ml_service.classify_skin_tone(
        (lightness, lightness, lightness)
    )

    assert category["name"] == expected


def test_pose_skin_tone_sampling_rejects_low_visibility(ml_service):
    landmarks = make_landmarks(ml_service)
    landmarks[ml_service.LM_LEFT_EYE].visibility = 0.39
    image = np.full((IMAGE_HEIGHT, IMAGE_WIDTH, 3), 145, dtype=np.uint8)

    assert (
        ml_service.sample_skin_tone_from_pose(
            image, landmarks, IMAGE_WIDTH, IMAGE_HEIGHT
        )
        is None
    )


def test_pose_skin_tone_sampling_returns_none_when_regions_are_off_image(
    ml_service,
):
    landmarks = make_landmarks(ml_service)
    for index in (
        ml_service.LM_LEFT_EYE,
        ml_service.LM_RIGHT_EYE,
        ml_service.LM_LEFT_EAR,
        ml_service.LM_RIGHT_EAR,
    ):
        landmarks[index].x = 1.5
    image = np.full((IMAGE_HEIGHT, IMAGE_WIDTH, 3), 145, dtype=np.uint8)

    assert (
        ml_service.sample_skin_tone_from_pose(
            image, landmarks, IMAGE_WIDTH, IMAGE_HEIGHT
        )
        is None
    )


@pytest.mark.parametrize("label", ["front", "side"])
def test_decode_and_detect_rejects_undecodable_image(ml_service, label):
    with pytest.raises(HTTPException) as error:
        ml_service.decode_and_detect(b"not an image", label)

    assert error.value.status_code == 400
    assert error.value.detail == f"Could not decode the {label} photo."


def test_decode_and_detect_converts_bgr_to_rgb(
    ml_service, monkeypatch
):
    source_image = np.zeros((20, 20, 3), dtype=np.uint8)
    source_image[:, :, 2] = 255
    encoded_ok, encoded_image = cv2.imencode(".png", source_image)
    assert encoded_ok
    landmarks = make_landmarks(ml_service)
    expected_result = make_result(landmarks)

    def detect(image):
        assert image.image_format == ml_service.mp.ImageFormat.SRGB
        assert image.numpy_view()[0, 0].tolist() == [255, 0, 0]
        return expected_result

    monkeypatch.setattr(ml_service, "landmarker", SimpleNamespace(detect=detect))

    cv_image, result, detected_landmarks = ml_service.decode_and_detect(
        encoded_image.tobytes(), "front"
    )

    assert cv_image.shape == (20, 20, 3)
    assert result is expected_result
    assert detected_landmarks is landmarks
