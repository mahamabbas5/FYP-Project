import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { auth } from '../firebaseConfig';
import { useAuthStatus } from '../AuthContext';

// Same rule as other screens: if testing on a real phone via Expo Go,
// 'localhost' won't work — use your PC's local network IP instead.
const API_URL = 'http://localhost:5000';

export default function ProfileSetupScreen() {
  const { markProfileComplete, bypassProfileSetupForNow } = useAuthStatus();
  const [city, setCity] = useState('');
  const [age, setAge] = useState('');
  const [photoUri, setPhotoUri] = useState(null);
  const [loading, setLoading] = useState(false);

  // All fields are optional here — only validated if the user actually
  // fills them in (e.g. a bad age value), never required to proceed.
  const [errors, setErrors] = useState({
    photo: '',
    age: '',
    general: '',
  });

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErrors((prev) => ({ ...prev, photo: 'Photo access is required to add a profile picture.' }));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      setPhotoUri(result.assets[0].uri);
      clearFieldError('photo');
    }
  };

  // Only checks fields that were actually filled in — nothing here is
  // required, so an entirely empty form passes validation too.
  const validate = () => {
    const newErrors = { photo: '', age: '', general: '' };
    let isValid = true;

    if (age.trim()) {
      const ageNum = parseInt(age, 10);
      if (isNaN(ageNum) || ageNum < 13 || ageNum > 100) {
        newErrors.age = 'Please enter a valid age between 13 and 100.';
        isValid = false;
      }
    }

    setErrors(newErrors);
    return isValid;
  };

  const saveProfile = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No signed-in user found. Please sign in again.');
    }
    const idToken = await currentUser.getIdToken();
    const ageNum = age.trim() ? parseInt(age, 10) : null;

    // Note: this sends the local photo URI as a placeholder string for now.
    // Actual image upload (to Firebase Storage or similar) is separate
    // work — flagged as a TODO rather than silently faking it as done.
    const response = await fetch(`${API_URL}/api/users/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        full_name: currentUser.displayName || null,
        city: city.trim() || null,
        age: ageNum,
        profile_photo_url: photoUri, // TODO: replace with uploaded URL once storage is wired up
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to save profile');
    }
  };

  const handleContinue = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      await saveProfile();
      setLoading(false);
      // Tells AuthContext the profile is now complete — it reactively
      // swaps the navigator to show Home, no manual navigation needed.
      markProfileComplete();
    } catch (error) {
      setLoading(false);
      setErrors((prev) => ({ ...prev, general: error.message || 'Something went wrong. Please try again.' }));
    }
  };

  // Skip saves whatever was already filled in (if anything) without
  // blocking, then lets the user into the app for this session only —
  // profile stays marked incomplete, so a future fresh login will offer
  // this screen again.
  const handleSkip = async () => {
    setLoading(true);
    try {
      await saveProfile();
    } catch (error) {
      // Even if saving partial info fails, don't block the user — this
      // screen is optional by design.
    }
    setLoading(false);
    bypassProfileSetupForNow();
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Complete your profile</Text>
      <Text style={styles.subtitle}>Optional — you can always add this later</Text>

      {!!errors.general && (
        <View style={styles.errorBox}>
          <Text style={styles.errorBoxText}>{errors.general}</Text>
        </View>
      )}

      <TouchableOpacity style={styles.photoPicker} onPress={pickImage}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.photoPreview} />
        ) : (
          <Text style={styles.photoPlaceholderText}>+ Add Photo</Text>
        )}
      </TouchableOpacity>
      {!!errors.photo && <Text style={[styles.fieldError, styles.centerText]}>{errors.photo}</Text>}

      <Text style={styles.label}>City</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Islamabad"
        placeholderTextColor="#999"
        value={city}
        onChangeText={setCity}
      />

      <Text style={styles.label}>Age</Text>
      <TextInput
        style={[styles.input, errors.age && styles.inputError]}
        placeholder="e.g. 24"
        placeholderTextColor="#999"
        value={age}
        onChangeText={(text) => {
          setAge(text);
          clearFieldError('age');
        }}
        keyboardType="number-pad"
        maxLength={3}
      />
      {!!errors.age && <Text style={styles.fieldError}>{errors.age}</Text>}

      <TouchableOpacity style={styles.button} onPress={handleContinue} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Continue</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={handleSkip} disabled={loading}>
        <Text style={styles.link}>Skip for now</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    padding: 24,
    justifyContent: 'center',
  },
  brand: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 16,
    color: '#3A2E2A',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    color: '#3A2E2A',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    color: '#7A6F6A',
    marginBottom: 20,
  },
  errorBox: {
    backgroundColor: '#FBE4E4',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  errorBoxText: {
    color: '#A23B3B',
    fontSize: 13,
    textAlign: 'center',
  },
  photoPicker: {
    alignSelf: 'center',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#F3E7DE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E4D2C4',
    overflow: 'hidden',
  },
  photoPreview: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholderText: {
    color: '#8A6D3B',
    fontSize: 12,
    fontWeight: '600',
  },
  centerText: {
    textAlign: 'center',
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    color: '#3A2E2A',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#F3E7DE',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#3A2E2A',
  },
  inputError: {
    borderWidth: 1,
    borderColor: '#D97575',
  },
  fieldError: {
    color: '#A23B3B',
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  button: {
    backgroundColor: '#5C4A42',
    borderRadius: 24,
    paddingVertical: 14,
    marginTop: 28,
    alignItems: 'center',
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