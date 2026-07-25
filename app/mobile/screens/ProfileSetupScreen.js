import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { auth } from '../firebaseConfig';

// Same rule as SignupScreen: if testing on a real phone via Expo Go,
// 'localhost' won't work — use your PC's local network IP instead.
const API_URL = 'http://localhost:5000';

export default function ProfileSetupScreen({ navigation }) {
  const [city, setCity] = useState('');
  const [age, setAge] = useState('');
  const [photoUri, setPhotoUri] = useState(null);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo access to add a profile picture.');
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
    }
  };

  const handleContinue = async () => {
    if (!city || !age) {
      Alert.alert('Missing info', 'Please enter your city and age.');
      return;
    }
    const ageNum = parseInt(age, 10);
    if (isNaN(ageNum) || ageNum < 13 || ageNum > 100) {
      Alert.alert('Invalid age', 'Please enter a valid age.');
      return;
    }

    setLoading(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('No signed-in user found. Please sign in again.');
      }
      const idToken = await currentUser.getIdToken();

      // Note: this sends the local photo URI as a placeholder string for now.
      // Actual image upload (to Firebase Storage or similar) is a separate
      // piece of work — flagging this as a TODO rather than silently faking it.
      const response = await fetch(`${API_URL}/api/users/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          full_name: currentUser.displayName || null,
          city,
          age: ageNum,
          profile_photo_url: photoUri || null, // TODO: replace with uploaded URL once storage is wired up
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save profile');
      }

      setLoading(false);
      navigation.replace('Home');
    } catch (error) {
      setLoading(false);
      Alert.alert('Something went wrong', error.message);
    }
  };

  const handleSkip = () => {
    navigation.replace('Home');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Complete your profile</Text>
      <Text style={styles.subtitle}>Just a couple more details</Text>

      <TouchableOpacity style={styles.photoPicker} onPress={pickImage}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.photoPreview} />
        ) : (
          <Text style={styles.photoPlaceholderText}>+ Add Photo</Text>
        )}
      </TouchableOpacity>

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
        style={styles.input}
        placeholder="e.g. 24"
        placeholderTextColor="#999"
        value={age}
        onChangeText={setAge}
        keyboardType="number-pad"
        maxLength={3}
      />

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
    marginBottom: 24,
  },
  photoPicker: {
    alignSelf: 'center',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#F3E7DE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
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