import React, { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Image, Platform, ScrollView } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { auth } from '../firebaseConfig';

const ML_API_URL = 'http://localhost:8000';
const API_URL = 'http://localhost:5000';

export default function BodyScanScreen({ navigation }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [heightConfirmed, setHeightConfirmed] = useState(false);
  const [captureMode, setCaptureMode] = useState(null);
  const [frontPhoto, setFrontPhoto] = useState(null);
  const [sidePhoto, setSidePhoto] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const cameraRef = useRef(null);

  const handleConfirmHeight = () => {
    const h = Number.parseFloat(heightCm);
    const w = weightKg.trim() ? Number.parseFloat(weightKg) : null;
    if (!Number.isFinite(h) || h < 100 || h > 230) {
      setErrorMessage('Please enter a realistic height in centimeters (100–230).'); return;
    }
    if (w !== null && (!Number.isFinite(w) || w < 30 || w > 200)) {
      setErrorMessage('Please enter a realistic weight in kilograms (30–200), or leave it blank.'); return;
    }
    setErrorMessage('');
    setHeightConfirmed(true);
  };

  const startCamera = (mode) => { setErrorMessage(''); setCaptureMode(mode); };

  const handleCapture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (captureMode === 'front') setFrontPhoto(photo); else setSidePhoto(photo);
      setCaptureMode(null); setResult(null); setErrorMessage('');
    } catch (error) { setErrorMessage('Failed to capture photo. Please try again.'); }
  };

  const handleUpload = async (mode) => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) { setErrorMessage('Photo library permission is needed to upload a picture.'); return; }
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85 });
      if (!picked.canceled && picked.assets && picked.assets[0]) {
        if (mode === 'front') setFrontPhoto(picked.assets[0]); else setSidePhoto(picked.assets[0]);
        setResult(null); setErrorMessage('');
      }
    } catch (error) { setErrorMessage('Could not open your photo library. Please try again.'); }
  };

  const retake = (mode) => {
    if (mode === 'front') setFrontPhoto(null); else setSidePhoto(null);
    setResult(null); setErrorMessage('');
  };

  const appendPhoto = async (formData, field, photo, filename) => {
    if (Platform.OS === 'web') {
      const response = await fetch(photo.uri);
      const blob = await response.blob();
      formData.append(field, blob, filename);
    } else {
      formData.append(field, { uri: photo.uri, name: filename, type: photo.mimeType || 'image/jpeg' });
    }
  };

  const handleSubmit = async () => {
    if (!frontPhoto || !sidePhoto) { setErrorMessage('Please capture or upload both the front-view and side-view photos.'); return; }
    setLoading(true); setErrorMessage('');
    try {
      const formData = new FormData();
      await appendPhoto(formData, 'front_image', frontPhoto, 'front_view.jpg');
      await appendPhoto(formData, 'side_image', sidePhoto, 'side_view.jpg');
      formData.append('height_cm', heightCm);
      if (weightKg.trim()) formData.append('weight_kg', weightKg.trim());

      const response = await fetch(ML_API_URL + '/estimate-measurements-2view', { method: 'POST', body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Failed to analyze both photos.');

      // Keep database persistence compatible with the existing measurements table.
      try {
        if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          const saveResponse = await fetch(API_URL + '/api/measurements', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + idToken },
            body: JSON.stringify({
              height_cm: data.measurements.height,
              weight_kg: weightKg.trim() ? Number.parseFloat(weightKg) : null,
              shoulder_width_cm: data.measurements.shoulder_width,
              hip_width_cm: data.measurements.hip_width,
              bust_circumference_cm: data.measurements.bust_circumference,
              waist_circumference_cm: data.measurements.waist_circumference,
              hip_circumference_cm: data.measurements.hip_circumference,
              body_shape: data.body_shape || null,
              skin_tone: data.skin_tone?.tone_category || null,
              needs_recapture: !!data.needs_recapture,
            }),
          });
          if (!saveResponse.ok) {
            console.warn('Measurement scan was analyzed but could not be saved.');
          } else {
            const savedMeasurement = await saveResponse.json();
            // Show the stabilized value immediately, matching what Profile will load.
            data.body_shape = savedMeasurement.body_shape || data.body_shape;
            data.body_shape_stability_note = savedMeasurement.body_shape_stability_note || null;
          }
        }
      } catch (saveError) { console.warn('Failed to save measurements:', saveError); }
      setResult(data);
    } catch (error) { setErrorMessage(error.message || 'Something went wrong. Please try again.'); }
    finally { setLoading(false); }
  };

  if (!permission) return <View style={styles.container} />;

  if (!heightConfirmed) {
    return (
      <ScrollView contentContainerStyle={styles.centerContainer} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Height & Weight</Text>
        <Text style={styles.subtitle}>Enter your height to scale both photos. Weight is optional and is saved with your scan.</Text>
        <ErrorMessage message={errorMessage} />
        <Text style={styles.inputLabel}>Height (cm)</Text>
        <TextInput style={styles.heightInput} placeholder="e.g. 165" placeholderTextColor="#999" value={heightCm}
          onChangeText={(v) => { setHeightCm(v); setErrorMessage(''); }} keyboardType="decimal-pad" maxLength={5} />
        <Text style={styles.inputLabel}>Weight (kg) — optional</Text>
        <TextInput style={styles.heightInput} placeholder="e.g. 60" placeholderTextColor="#999" value={weightKg}
          onChangeText={(v) => { setWeightKg(v); setErrorMessage(''); }} keyboardType="decimal-pad" maxLength={5} />
        <TouchableOpacity style={[styles.button, styles.buttonSpaced]} onPress={handleConfirmHeight}><Text style={styles.buttonText}>Continue</Text></TouchableOpacity>
      </ScrollView>
    );
  }

  if (captureMode && !permission.granted) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.title}>Camera access needed</Text>
        <Text style={styles.subtitle}>FitCheck needs camera access to take your {captureMode} photo.</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}><Text style={styles.buttonText}>Grant Permission</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setCaptureMode(null)}><Text style={styles.link}>Cancel</Text></TouchableOpacity>
      </View>
    );
  }

  if (captureMode) {
    return (
      <View style={styles.container}>
        <CameraView style={styles.camera} facing="back" ref={cameraRef}>
          <View style={styles.overlay}><View style={styles.instructionBox}>
            <Text style={styles.instructionText}>{captureMode === 'front'
              ? 'FRONT VIEW: Face the camera. Keep your full body, head to feet, visible with arms slightly away from your sides.'
              : 'SIDE VIEW: Turn approximately 90° sideways. Keep your full body, head to feet, visible and stand naturally.'}</Text>
          </View></View>
        </CameraView>
        <View style={styles.captureBar}>
          <TouchableOpacity style={styles.captureButton} onPress={handleCapture}><View style={styles.captureButtonInner} /></TouchableOpacity>
          <TouchableOpacity onPress={() => setCaptureMode(null)}><Text style={styles.cameraCancel}>Cancel</Text></TouchableOpacity>
        </View>
      </View>
    );
  }

  if (result) {
    const { measurements = {}, flags = {}, body_shape, skin_tone, quality_score, needs_recapture, notes } = result;
    return (
      <ScrollView contentContainerStyle={styles.centerContainer}>
        <Text style={styles.title}>Your Measurements</Text>
        {needs_recapture && <View style={styles.warningBox}><Text style={styles.warningText}>Some measurements could not be estimated or are outside the expected range. Consider retaking both photos in good lighting with your full body visible.</Text></View>}
        <View style={styles.resultsGrid}>
          {Object.entries(measurements).map(([key, value]) => (
            <View key={key} style={styles.resultRow}>
              <Text style={styles.resultLabel}>{formatLabel(key)}</Text>
              <Text style={[styles.resultValue, flags[key] && styles.resultValueFlagged]}>{value !== null && value !== undefined ? value + ' cm' : 'Not detected'}</Text>
            </View>
          ))}
        </View>
        <View style={styles.featureCard}>
          <Text style={styles.featureTitle}>Body Shape</Text>
          <Text style={styles.featureValue}>{body_shape || 'Could not classify'}</Text>
          {!!result.body_shape_stability_note && <Text style={styles.featureNote}>{result.body_shape_stability_note}</Text>}
        </View>
        <View style={styles.featureCard}>
          <Text style={styles.featureTitle}>Skin Tone Estimate</Text>
          <Text style={styles.featureValue}>{(skin_tone && skin_tone.tone_category) || 'Could not estimate'}</Text>
          {!!(skin_tone && skin_tone.fitzpatrick_estimate) && <Text style={styles.featureNote}>Heuristic category: {skin_tone.fitzpatrick_estimate}</Text>}
          {!!(skin_tone && skin_tone.recommended_colors && skin_tone.recommended_colors.length) && <Text style={styles.featureNote}>Suggested colors: {skin_tone.recommended_colors.join(', ')}</Text>}
          {!!(skin_tone && skin_tone.avoid_colors && skin_tone.avoid_colors.length) && <Text style={styles.featureNote}>Colors to reconsider: {skin_tone.avoid_colors.join(', ')}</Text>}
        </View>
        {quality_score !== undefined && <Text style={styles.featureNote}>Pose visibility score: {quality_score}% (not a measurement-accuracy score)</Text>}
        {!!notes && <Text style={styles.disclaimer}>{notes}</Text>}
        <TouchableOpacity style={styles.button} onPress={() => { setResult(null); setFrontPhoto(null); setSidePhoto(null); }}><Text style={styles.buttonText}>New Scan</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.link}>Done</Text></TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.centerContainer}>
      <Text style={styles.title}>Body Measurements</Text>
      <Text style={styles.subtitle}>Capture two full-body photos so FitCheck can estimate body width and depth.</Text>
      <ErrorMessage message={errorMessage} />
      <PhotoCard title="Front View" description="Stand facing the camera, arms slightly away from your body." photo={frontPhoto}
        onTake={() => startCamera('front')} onUpload={() => handleUpload('front')} onRetake={() => retake('front')} />
      <PhotoCard title="Side View" description="Turn approximately 90° sideways and keep your full body in frame." photo={sidePhoto}
        onTake={() => startCamera('side')} onUpload={() => handleUpload('side')} onRetake={() => retake('side')} />
      <TouchableOpacity style={[styles.button, styles.buttonSpaced, (!frontPhoto || !sidePhoto || loading) && styles.buttonDisabled]}
        onPress={handleSubmit} disabled={!frontPhoto || !sidePhoto || loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Analyze Measurements</Text>}
      </TouchableOpacity>
      <Text style={styles.disclaimer}>For best results: use a plain background, even lighting, fitted clothing, and keep your head and feet visible in both photos. Estimates are approximate, not clinical measurements.</Text>
    </ScrollView>
  );
}

function PhotoCard({ title, description, photo, onTake, onUpload, onRetake }) {
  return (
    <View style={styles.photoCard}>
      <Text style={styles.featureTitle}>{title}</Text>
      <Text style={styles.featureNote}>{description}</Text>
      {photo ? <>
        <Image source={{ uri: photo.uri }} style={styles.photoPreview} />
        <TouchableOpacity style={styles.secondaryButton} onPress={onRetake}><Text style={styles.secondaryButtonText}>Retake / Replace</Text></TouchableOpacity>
      </> : <View style={styles.photoActions}>
        <TouchableOpacity style={styles.buttonSmall} onPress={onTake}><Text style={styles.buttonText}>Take Photo</Text></TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={onUpload}><Text style={styles.secondaryButtonText}>Upload Photo</Text></TouchableOpacity>
      </View>}
    </View>
  );
}

function ErrorMessage({ message }) {
  if (!message) return null;
  return <View style={styles.errorBox}><Text style={styles.errorText}>{message}</Text></View>;
}

function formatLabel(key) {
  const labels = { height: 'Height', shoulder_width: 'Shoulder Width', hip_width: 'Hip Width',
    bust_circumference: 'Bust Circumference', waist_circumference: 'Waist Circumference', hip_circumference: 'Hip Circumference' };
  return labels[key] || key;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  centerContainer: { flexGrow: 1, backgroundColor: '#FBF1EA', justifyContent: 'center', alignItems: 'center', padding: 24 },
  camera: { flex: 1 }, overlay: { flex: 1, justifyContent: 'flex-start', alignItems: 'center', paddingTop: 60 },
  instructionBox: { backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12, marginHorizontal: 24 },
  instructionText: { color: '#fff', fontSize: 14, textAlign: 'center' },
  captureBar: { backgroundColor: '#000', paddingVertical: 20, alignItems: 'center', gap: 12 },
  captureButton: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  captureButtonInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff' },
  cameraCancel: { color: '#fff', fontSize: 14, padding: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#3A2E2A', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#7A6F6A', textAlign: 'center', marginBottom: 20 },
  inputLabel: { fontSize: 12, color: '#3A2E2A', marginBottom: 6, marginTop: 8 },
  heightInput: { backgroundColor: '#F3E7DE', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 14, fontSize: 22, fontWeight: '600', color: '#3A2E2A', textAlign: 'center', width: 180, marginBottom: 4 },
  buttonSpaced: { marginTop: 16 },
  button: { backgroundColor: '#5C4A42', borderRadius: 24, paddingVertical: 14, paddingHorizontal: 28, alignItems: 'center', width: '100%' },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  buttonSmall: { backgroundColor: '#5C4A42', borderRadius: 20, paddingVertical: 11, paddingHorizontal: 16, alignItems: 'center', flex: 1 },
  secondaryButton: { backgroundColor: '#E8D8CC', borderRadius: 20, paddingVertical: 11, paddingHorizontal: 16, alignItems: 'center', flex: 1 },
  secondaryButtonText: { color: '#5C4A42', fontWeight: '600', fontSize: 13 },
  photoCard: { backgroundColor: '#FFF9F5', borderRadius: 18, padding: 16, width: '100%', marginBottom: 16, borderWidth: 1, borderColor: '#E4D2C4' },
  photoActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  photoPreview: { width: '100%', height: 210, borderRadius: 12, marginTop: 12, marginBottom: 10, resizeMode: 'contain', backgroundColor: '#F3E7DE' },
  featureCard: { backgroundColor: '#FFF9F5', borderRadius: 16, padding: 16, width: '100%', marginBottom: 12, borderWidth: 1, borderColor: '#E4D2C4' },
  featureTitle: { fontSize: 15, fontWeight: '700', color: '#3A2E2A', marginBottom: 5 },
  featureValue: { fontSize: 18, fontWeight: '700', color: '#5C4A42' },
  featureNote: { fontSize: 12, color: '#7A6F6A', marginTop: 5 },
  resultsGrid: { width: '100%', marginBottom: 16 },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#E4D2C4' },
  resultLabel: { fontSize: 14, color: '#3A2E2A', flex: 1 },
  resultValue: { fontSize: 14, fontWeight: '600', color: '#3A2E2A' },
  resultValueFlagged: { color: '#B77A27' },
  errorBox: { backgroundColor: '#FBE4E4', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 14, width: '100%' },
  errorText: { color: '#A23B3B', fontSize: 13, textAlign: 'center' },
  warningBox: { backgroundColor: '#FBF0DE', borderRadius: 12, padding: 12, marginBottom: 16, width: '100%' },
  warningText: { color: '#8A6D3B', fontSize: 13, textAlign: 'center' },
  disclaimer: { fontSize: 11, color: '#8A7A72', textAlign: 'center', lineHeight: 16, marginTop: 12, marginBottom: 16 },
  link: { marginTop: 14, textAlign: 'center', color: '#7A6F6A', fontSize: 13 },
});
