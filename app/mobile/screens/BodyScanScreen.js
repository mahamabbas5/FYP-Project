import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  Platform,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { auth } from '../firebaseConfig';

// ML service (Python/FastAPI, port 8000) does the actual measurement math.
const ML_API_URL = 'http://localhost:8000';
// Node backend (Express, port 5000) is what persists results to Postgres.
const API_URL = 'http://localhost:5000';

export default function BodyScanScreen({ navigation }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [heightConfirmed, setHeightConfirmed] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState(null); // { uri, base64 }
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const cameraRef = useRef(null);

  const handleConfirmHeight = () => {
    const parsedHeight = parseFloat(heightCm);
    if (isNaN(parsedHeight) || parsedHeight < 100 || parsedHeight > 230) {
      setErrorMessage('Please enter a realistic height in centimeters (e.g. 165).');
      return;
    }

    if (weightKg.trim()) {
      const parsedWeight = parseFloat(weightKg);
      if (isNaN(parsedWeight) || parsedWeight < 30 || parsedWeight > 200) {
        setErrorMessage('Please enter a realistic weight in kilograms (e.g. 60), or leave it blank.');
        return;
      }
    }

    setErrorMessage('');
    setHeightConfirmed(true);
  };

  const handleCapture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      setCapturedPhoto(photo);
      setErrorMessage('');
      setResult(null);
    } catch (error) {
      setErrorMessage('Failed to capture photo. Please try again.');
    }
  };

  const handleRetake = () => {
    setCapturedPhoto(null);
    setResult(null);
    setErrorMessage('');
  };

  const handleSubmit = async () => {
    if (!capturedPhoto) return;

    setLoading(true);
    setErrorMessage('');

    try {
      const formData = new FormData();

      if (Platform.OS === 'web') {
        // On web, the captured photo URI is a blob URL — fetch it back
        // into an actual Blob/File before attaching to FormData.
        const response = await fetch(capturedPhoto.uri);
        const blob = await response.blob();
        formData.append('image', blob, 'body_scan.jpg');
      } else {
        // React Native's FormData expects this file-descriptor shape
        // for native platforms (iOS/Android), not a Blob.
        formData.append('image', {
          uri: capturedPhoto.uri,
          name: 'body_scan.jpg',
          type: 'image/jpeg',
        });
      }

      formData.append('height_cm', heightCm);
      if (weightKg.trim()) {
        formData.append('weight_kg', weightKg);
      }

      const response = await fetch(`${ML_API_URL}/estimate-measurements`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to analyze photo');
      }

      // Persist this scan to our own database — separate call from the
      // ML service, since that service doesn't know about our users
      // table or have a way to identify who's asking.
      try {
        const idToken = await auth.currentUser.getIdToken();
        await fetch(`${API_URL}/api/measurements`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            height_cm: data.measurements.height,
            weight_kg: weightKg.trim() ? parseFloat(weightKg) : null,
            shoulder_width_cm: data.measurements.shoulder_width,
            hip_width_cm: data.measurements.hip_width,
            bust_circumference_cm: data.measurements.bust_circumference,
            waist_circumference_cm: data.measurements.waist_circumference,
          }),
        });
      } catch (saveError) {
        // Don't block showing results just because saving failed — the
        // user still gets their measurements this session, but we log
        // this so it's visible during development/debugging.
        console.error('Failed to save measurements:', saveError);
      }

      setResult(data);
    } catch (error) {
      setErrorMessage(error.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Camera permission not yet resolved
  if (!permission) {
    return <View style={styles.container} />;
  }

  // Step 1: ask for height first — this is what replaces the A4 sheet
  // as the scale reference, so we need it before opening the camera.
  if (!heightConfirmed) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.title}>Height & Weight</Text>
        <Text style={styles.subtitle}>
          We use these to accurately scale and refine your measurements — no need for a ruler or reference object.
        </Text>

        {!!errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        <Text style={styles.inputLabel}>Height (cm)</Text>
        <TextInput
          style={styles.heightInput}
          placeholder="e.g. 165"
          placeholderTextColor="#999"
          value={heightCm}
          onChangeText={(text) => {
            setHeightCm(text);
            setErrorMessage('');
          }}
          keyboardType="number-pad"
          maxLength={3}
        />

        <Text style={styles.inputLabel}>Weight (kg) — optional, improves accuracy</Text>
        <TextInput
          style={styles.heightInput}
          placeholder="e.g. 60"
          placeholderTextColor="#999"
          value={weightKg}
          onChangeText={(text) => {
            setWeightKg(text);
            setErrorMessage('');
          }}
          keyboardType="number-pad"
          maxLength={3}
        />

        <TouchableOpacity style={[styles.button, styles.buttonSpaced]} onPress={handleConfirmHeight}>
          <Text style={styles.buttonText}>Continue</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Permission denied — ask for it
  if (!permission.granted) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.title}>Camera access needed</Text>
        <Text style={styles.subtitle}>
          FitCheck needs camera access to scan your body measurements.
        </Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Results screen — shown after a successful analysis
  if (result) {
    const { measurements, needs_recapture, flags } = result;
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.title}>Your Measurements</Text>

        {needs_recapture && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              Some measurements look outside the expected range. Consider retaking the photo
              with better lighting and a clearly visible A4 sheet.
            </Text>
          </View>
        )}

        <View style={styles.resultsGrid}>
          {Object.entries(measurements).map(([key, value]) => (
            <View key={key} style={styles.resultRow}>
              <Text style={styles.resultLabel}>{formatLabel(key)}</Text>
              <Text style={[styles.resultValue, flags[key] && styles.resultValueFlagged]}>
                {value !== null ? `${value} cm` : 'Not detected'}
              </Text>
            </View>
          ))}
        </View>

        <TouchableOpacity style={styles.button} onPress={handleRetake}>
          <Text style={styles.buttonText}>Retake Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.link}>Done</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Preview screen — shown after capture, before submitting
  if (capturedPhoto) {
    return (
      <View style={styles.centerContainer}>
        <Image source={{ uri: capturedPhoto.uri }} style={styles.preview} />

        {!!errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Analyze Measurements</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={handleRetake} disabled={loading}>
          <Text style={styles.link}>Retake Photo</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Live camera screen — the default state
  return (
    <View style={styles.container}>
      <CameraView style={styles.camera} facing="back" ref={cameraRef}>
        <View style={styles.overlay}>
          <View style={styles.instructionBox}>
            <Text style={styles.instructionText}>
              Stand full-body in frame, facing the camera
            </Text>
          </View>
        </View>
      </CameraView>

      <View style={styles.captureBar}>
        <TouchableOpacity style={styles.captureButton} onPress={handleCapture}>
          <View style={styles.captureButtonInner} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function formatLabel(key) {
  const labels = {
    height: 'Height',
    shoulder_width: 'Shoulder Width',
    hip_width: 'Hip Width',
    bust_circumference: 'Bust',
    waist_circumference: 'Waist',
  };
  return labels[key] || key;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  camera: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 60,
  },
  instructionBox: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginHorizontal: 24,
  },
  instructionText: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
  },
  captureBar: {
    backgroundColor: '#000',
    paddingVertical: 24,
    alignItems: 'center',
  },
  captureButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#3A2E2A',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#7A6F6A',
    textAlign: 'center',
    marginBottom: 24,
  },
  heightInput: {
    backgroundColor: '#F3E7DE',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 24,
    fontWeight: '600',
    color: '#3A2E2A',
    textAlign: 'center',
    width: 160,
    marginBottom: 4,
  },
  heightUnit: {
    fontSize: 13,
    color: '#7A6F6A',
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 12,
    color: '#3A2E2A',
    marginBottom: 6,
    marginTop: 8,
  },
  buttonSpaced: {
    marginTop: 16,
  },
  preview: {
    width: '100%',
    height: 400,
    borderRadius: 16,
    marginBottom: 20,
  },
  errorBox: {
    backgroundColor: '#FBE4E4',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
    width: '100%',
  },
  errorText: {
    color: '#A23B3B',
    fontSize: 13,
    textAlign: 'center',
  },
  warningBox: {
    backgroundColor: '#FBF0DE',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  warningText: {
    color: '#8A6D3B',
    fontSize: 13,
    textAlign: 'center',
  },
  resultsGrid: {
    width: '100%',
    marginBottom: 24,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E4D2C4',
  },
  resultLabel: {
    fontSize: 15,
    color: '#3A2E2A',
  },
  resultValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#3A2E2A',
  },
  resultValueFlagged: {
    color: '#D9A34E',
  },
  button: {
    backgroundColor: '#5C4A42',
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
    width: '100%',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  link: {
    marginTop: 16,
    textAlign: 'center',
    color: '#7A6F6A',
    fontSize: 13,
  },
});