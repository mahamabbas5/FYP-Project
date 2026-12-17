import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import {
  useCameraPermissions,
  __mockTakePictureAsync,
} from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { auth } from '../../firebaseConfig';
import BodyScanScreen from '../../screens/BodyScanScreen';

jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  const takePictureAsync = jest.fn();

  return {
    CameraView: React.forwardRef(function MockCameraView({ children }, ref) {
      React.useImperativeHandle(ref, () => ({ takePictureAsync }));
      return React.createElement(View, { testID: 'camera-view' }, children);
    }),
    useCameraPermissions: jest.fn(),
    __mockTakePictureAsync: takePictureAsync,
  };
});

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const navigation = {
  goBack: jest.fn(),
};

class MockFormData {
  constructor() {
    this.entries = [];
  }

  append(...args) {
    this.entries.push(args);
  }
}

let cameraPermission;
let requestCameraPermission;
let originalFetch;
let originalFormData;

function createResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

function createPhoto(uri, mimeType = 'image/jpeg') {
  return { uri, mimeType };
}

function createMeasurementResult(overrides = {}) {
  return {
    measurements: {
      height: 165,
      shoulder_width: 38,
      hip_width: 40,
      bust_circumference: 90,
      waist_circumference: 70,
      hip_circumference: 95,
    },
    body_shape: 'Hourglass',
    skin_tone: { tone_category: 'Medium' },
    flags: {},
    quality_score: 92,
    needs_recapture: false,
    notes: 'Estimates are approximate.',
    ...overrides,
  };
}

function jsonText(node) {
  if (typeof node === 'string') return node;
  if (!node || typeof node !== 'object') return '';
  return (node.children || []).map(jsonText).join('');
}

function collectNodes(node, predicate) {
  if (!node || typeof node !== 'object') return [];

  return [
    ...(predicate(node) ? [node] : []),
    ...(node.children || []).flatMap((child) => collectNodes(child, predicate)),
  ];
}

async function renderBodyScanScreen() {
  return render(<BodyScanScreen navigation={navigation} />);
}

async function enterMeasurements(screen, height = '165', weight = '') {
  await fireEvent.changeText(screen.getByPlaceholderText('e.g. 165'), height);
  await fireEvent.changeText(screen.getByPlaceholderText('e.g. 60'), weight);
}

async function enterPhotoSelection(screen, height = '165', weight = '') {
  await enterMeasurements(screen, height, weight);
  await fireEvent.press(screen.getByText('Continue'));
}

async function uploadNextPhoto(screen, photo) {
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValueOnce({
    granted: true,
  });
  ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [photo],
  });
  await fireEvent.press(screen.getAllByText('Upload Photo')[0]);
}

function getCameraCaptureButton(screen) {
  return screen.root.queryAll((node) => {
    const style = StyleSheet.flatten(node.props.style);
    return node.type === 'View' && style?.width === 72;
  })[0];
}

beforeAll(() => {
  originalFetch = global.fetch;
  originalFormData = global.FormData;
});

beforeEach(() => {
  cameraPermission = { granted: true };
  requestCameraPermission = jest.fn().mockResolvedValue({ granted: true });
  useCameraPermissions.mockReset().mockImplementation(() => [
    cameraPermission,
    requestCameraPermission,
  ]);
  __mockTakePictureAsync.mockReset().mockResolvedValue(
    createPhoto('file:///captured.jpg')
  );
  ImagePicker.requestMediaLibraryPermissionsAsync.mockReset();
  ImagePicker.launchImageLibraryAsync.mockReset();
  global.fetch = jest.fn();
  global.FormData = MockFormData;
  auth.currentUser = null;
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  global.fetch = originalFetch;
  global.FormData = originalFormData;
});

describe('BodyScanScreen', () => {
  test('renders height and optional weight inputs', async () => {
    const screen = await renderBodyScanScreen();

    expect(screen.getByText('Height & Weight')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. 165')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. 60')).toBeTruthy();
    expect(screen.getByText(/Weight is optional/)).toBeTruthy();
  });

  test('accepts a valid height', async () => {
    const screen = await renderBodyScanScreen();
    await enterMeasurements(screen, '165');

    await fireEvent.press(screen.getByText('Continue'));

    expect(screen.getByText('Body Measurements')).toBeTruthy();
    expect(screen.queryByText(/realistic height/)).toBeNull();
  });

  test('rejects a height below 100 cm', async () => {
    const screen = await renderBodyScanScreen();
    await enterMeasurements(screen, '99');

    await fireEvent.press(screen.getByText('Continue'));

    expect(
      screen.getByText('Please enter a realistic height in centimeters (100–230).')
    ).toBeTruthy();
    expect(screen.getByText('Height & Weight')).toBeTruthy();
  });

  test('rejects a height above 230 cm', async () => {
    const screen = await renderBodyScanScreen();
    await enterMeasurements(screen, '231');

    await fireEvent.press(screen.getByText('Continue'));

    expect(
      screen.getByText('Please enter a realistic height in centimeters (100–230).')
    ).toBeTruthy();
    expect(screen.getByText('Height & Weight')).toBeTruthy();
  });

  test('accepts a valid weight', async () => {
    const screen = await renderBodyScanScreen();
    await enterMeasurements(screen, '165', '60');

    await fireEvent.press(screen.getByText('Continue'));

    expect(screen.getByText('Body Measurements')).toBeTruthy();
    expect(screen.queryByText(/realistic weight/)).toBeNull();
  });

  test('rejects a weight below 30 kg', async () => {
    const screen = await renderBodyScanScreen();
    await enterMeasurements(screen, '165', '29');

    await fireEvent.press(screen.getByText('Continue'));

    expect(
      screen.getByText(
        'Please enter a realistic weight in kilograms (30–200), or leave it blank.'
      )
    ).toBeTruthy();
    expect(screen.getByText('Height & Weight')).toBeTruthy();
  });

  test('rejects a weight above 200 kg', async () => {
    const screen = await renderBodyScanScreen();
    await enterMeasurements(screen, '165', '201');

    await fireEvent.press(screen.getByText('Continue'));

    expect(
      screen.getByText(
        'Please enter a realistic weight in kilograms (30–200), or leave it blank.'
      )
    ).toBeTruthy();
    expect(screen.getByText('Height & Weight')).toBeTruthy();
  });

  test('allows weight to be empty and omits it from the ML request', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen, '165', '');
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));
    global.fetch.mockResolvedValueOnce(createResponse(createMeasurementResult()));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    const [, options] = global.fetch.mock.calls[0];
    expect(options.body.entries).toContainEqual(['height_cm', '165']);
    expect(options.body.entries.some(([field]) => field === 'weight_kg')).toBe(false);
    expect(screen.getByText('Your Measurements')).toBeTruthy();
  });

  test('requires both photos before measurement submission', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    const disabledAction = collectNodes(
      screen.toJSON(),
      (node) => node.props?.accessibilityState?.disabled === true
    ).find((node) => jsonText(node).includes('Analyze Measurements'));
    expect(disabledAction).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('requests camera permission and shows the permission screen when denied', async () => {
    cameraPermission = { granted: false };
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);

    await fireEvent.press(screen.getAllByText('Take Photo')[0]);

    expect(screen.getByText('Camera access needed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Grant Permission'));
    expect(requestCameraPermission).toHaveBeenCalledTimes(1);

    cameraPermission = { granted: true };
    await screen.rerender(<BodyScanScreen navigation={navigation} />);

    expect(screen.getByTestId('camera-view')).toBeTruthy();
  });

  test('captures an image from the camera', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await fireEvent.press(screen.getAllByText('Take Photo')[0]);

    expect(screen.getByText(/FRONT VIEW:/)).toBeTruthy();
    await fireEvent.press(getCameraCaptureButton(screen));

    expect(__mockTakePictureAsync).toHaveBeenCalledWith({ quality: 0.85 });
    expect(screen.getByText('Retake / Replace')).toBeTruthy();
    expect(screen.queryByTestId('camera-view')).toBeNull();
  });

  test('selects an image from the gallery', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    const photo = createPhoto('file:///gallery-front.jpg');

    await uploadNextPhoto(screen, photo);

    expect(
      ImagePicker.requestMediaLibraryPermissionsAsync
    ).toHaveBeenCalledTimes(1);
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
    });
    expect(screen.getByText('Retake / Replace')).toBeTruthy();
  });

  test('leaves the photo unchanged when gallery selection is cancelled', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValueOnce({
      granted: true,
    });
    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: true,
      assets: [],
    });

    await fireEvent.press(screen.getAllByText('Upload Photo')[0]);

    expect(screen.queryByText('Retake / Replace')).toBeNull();
    expect(screen.getAllByText('Upload Photo')).toHaveLength(2);
  });

  test('retakes and replaces a selected photo', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///original-front.jpg'));

    await fireEvent.press(screen.getByText('Retake / Replace'));
    expect(screen.getAllByText('Upload Photo')).toHaveLength(2);

    await uploadNextPhoto(screen, createPhoto('file:///replacement-front.jpg'));

    const images = collectNodes(screen.toJSON(), (node) => node.type === 'Image');
    expect(images).toHaveLength(1);
    expect(images[0].props.source.uri).toBe('file:///replacement-front.jpg');
  });

  test('shows a camera capture error after returning to photo selection', async () => {
    __mockTakePictureAsync.mockRejectedValue(new Error('camera failed'));
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await fireEvent.press(screen.getAllByText('Take Photo')[0]);

    await fireEvent.press(getCameraCaptureButton(screen));
    await fireEvent.press(screen.getByText('Cancel'));

    expect(
      screen.getByText('Failed to capture photo. Please try again.')
    ).toBeTruthy();
  });

  test('shows an error when gallery access fails', async () => {
    ImagePicker.requestMediaLibraryPermissionsAsync.mockRejectedValue(
      new Error('picker failed')
    );
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);

    await fireEvent.press(screen.getAllByText('Upload Photo')[0]);

    expect(
      screen.getByText('Could not open your photo library. Please try again.')
    ).toBeTruthy();
  });

  test('sends both images as multipart fields to the ML API', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(
      screen,
      createPhoto('file:///side.png', 'image/png')
    );
    global.fetch.mockResolvedValueOnce(createResponse(createMeasurementResult()));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/estimate-measurements-2view',
      expect.objectContaining({ method: 'POST' })
    );
    const [, options] = global.fetch.mock.calls[0];
    expect(options.body.entries).toEqual(
      expect.arrayContaining([
        [
          'front_image',
          {
            uri: 'file:///front.jpg',
            name: 'front_view.jpg',
            type: 'image/jpeg',
          },
        ],
        [
          'side_image',
          {
            uri: 'file:///side.png',
            name: 'side_view.jpg',
            type: 'image/png',
          },
        ],
      ])
    );
  });

  test('sends the entered height and optional weight to the ML API', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen, '172', '68.5');
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));
    global.fetch.mockResolvedValueOnce(createResponse(createMeasurementResult()));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    const [, options] = global.fetch.mock.calls[0];
    expect(options.body.entries).toContainEqual(['height_cm', '172']);
    expect(options.body.entries).toContainEqual(['weight_kg', '68.5']);
  });

  test('displays measurements returned by the ML service', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));
    global.fetch.mockResolvedValueOnce(
      createResponse(createMeasurementResult())
    );

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(screen.getByText('Your Measurements')).toBeTruthy();
    expect(screen.getByText('Height')).toBeTruthy();
    expect(screen.getByText('Shoulder Width')).toBeTruthy();
    expect(screen.getByText('38 cm')).toBeTruthy();
    expect(screen.getByText('Hourglass')).toBeTruthy();
    expect(screen.getByText('Medium')).toBeTruthy();
  });

  test('uses the existing fallback for missing measurement values', async () => {
    const result = createMeasurementResult({
      measurements: { height: 165, shoulder_width: null },
    });
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));
    global.fetch.mockResolvedValueOnce(createResponse(result));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(screen.getByText('Not detected')).toBeTruthy();
    expect(screen.getByText('165 cm')).toBeTruthy();
  });

  test('shows the recapture warning when needs_recapture is true', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));
    global.fetch.mockResolvedValueOnce(
      createResponse(createMeasurementResult({ needs_recapture: true }))
    );

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(
      screen.getByText(
        'Some measurements could not be estimated or are outside the expected range. Consider retaking both photos in good lighting with your full body visible.'
      )
    ).toBeTruthy();
  });

  test('saves successful measurements to the backend', async () => {
    const user = {
      getIdToken: jest.fn().mockResolvedValue('test-id-token'),
    };
    auth.currentUser = user;
    const result = createMeasurementResult();
    global.fetch
      .mockResolvedValueOnce(createResponse(result))
      .mockResolvedValueOnce(
        createResponse({
          body_shape: 'Pear',
          body_shape_stability_note: 'Previous classification kept.',
        })
      );
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[1][0]).toBe(
      'http://localhost:5000/api/measurements'
    );
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({
      height_cm: 165,
      weight_kg: null,
      shoulder_width_cm: 38,
      hip_width_cm: 40,
      bust_circumference_cm: 90,
      waist_circumference_cm: 70,
      hip_circumference_cm: 95,
      body_shape: 'Hourglass',
      skin_tone: 'Medium',
      needs_recapture: false,
    });
    expect(screen.getByText('Pear')).toBeTruthy();
    expect(screen.getByText('Previous classification kept.')).toBeTruthy();
  });

  test('includes the Firebase ID token in the backend save request', async () => {
    auth.currentUser = {
      getIdToken: jest.fn().mockResolvedValue('firebase-token-123'),
    };
    global.fetch
      .mockResolvedValueOnce(createResponse(createMeasurementResult()))
      .mockResolvedValueOnce(createResponse({ body_shape: 'Hourglass' }));
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(global.fetch.mock.calls[1][1].headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer firebase-token-123',
    });
  });

  test('keeps the ML result visible when saving measurements fails', async () => {
    auth.currentUser = {
      getIdToken: jest.fn().mockResolvedValue('firebase-token-123'),
    };
    global.fetch
      .mockResolvedValueOnce(createResponse(createMeasurementResult()))
      .mockResolvedValueOnce(
        createResponse({ error: 'save unavailable' }, { ok: false, status: 500 })
      );
    const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));

    await fireEvent.press(screen.getByText('Analyze Measurements'));

    expect(screen.getByText('Your Measurements')).toBeTruthy();
    expect(screen.getByText('38 cm')).toBeTruthy();
    expect(consoleWarn).toHaveBeenCalledWith(
      'Measurement scan was analyzed but could not be saved.'
    );
  });

  test('starts a new scan with previous images and results cleared', async () => {
    const screen = await renderBodyScanScreen();
    await enterPhotoSelection(screen);
    await uploadNextPhoto(screen, createPhoto('file:///front.jpg'));
    await uploadNextPhoto(screen, createPhoto('file:///side.jpg'));
    global.fetch.mockResolvedValueOnce(createResponse(createMeasurementResult()));

    await fireEvent.press(screen.getByText('Analyze Measurements'));
    expect(screen.getByText('Your Measurements')).toBeTruthy();

    await fireEvent.press(screen.getByText('New Scan'));

    expect(screen.getByText('Body Measurements')).toBeTruthy();
    expect(screen.queryByText('Your Measurements')).toBeNull();
    expect(screen.queryByText('Retake / Replace')).toBeNull();
    expect(screen.getAllByText('Upload Photo')).toHaveLength(2);
  });
});
