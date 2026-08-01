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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import { authFlags } from '../authFlags';

// If testing on a real phone via Expo Go, 'localhost' will NOT work —
// use your PC's local network IP instead, e.g. http://192.168.1.5:5000
const API_URL = 'http://localhost:5000';

// Restricted to Gmail addresses only, per product decision — this means
// Outlook, Yahoo, university (.edu), and other domains will be rejected
// even if they're otherwise valid, real email addresses.
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;

// Requires: at least 8 characters, one uppercase, one lowercase, one number.
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export default function SignupScreen({ navigation }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // One error slot per field, shown directly under that field.
  const [errors, setErrors] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    general: '', // for things not tied to a specific field, e.g. "email already in use"
  });

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const newErrors = { fullName: '', email: '', password: '', confirmPassword: '', general: '' };
    let isValid = true;

    if (!fullName.trim()) {
      newErrors.fullName = 'Please enter your name.';
      isValid = false;
    }

    if (!email.trim()) {
      newErrors.email = 'Please enter your email.';
      isValid = false;
    } else if (!EMAIL_REGEX.test(email.trim())) {
      newErrors.email = 'Please enter a valid Gmail address, e.g. name@gmail.com';
      isValid = false;
    }

    if (!password) {
      newErrors.password = 'Please enter a password.';
      isValid = false;
    } else if (!PASSWORD_REGEX.test(password)) {
      newErrors.password = 'At least 8 characters, with an uppercase letter, a lowercase letter, and a number.';
      isValid = false;
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password.';
      isValid = false;
    } else if (password && confirmPassword && password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match.';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSignup = async () => {
    if (!validate()) return;

    setLoading(true);
    authFlags.suppressRedirect = true;
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await userCredential.user.getIdToken();

      const response = await fetch(`${API_URL}/api/users/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ full_name: fullName }),
      });

      if (!response.ok) {
        throw new Error('Failed to create profile on server');
      }

      await signOut(auth);
      authFlags.suppressRedirect = false;

      setLoading(false);
      navigation.replace('Login');
    } catch (error) {
      authFlags.suppressRedirect = false;
      setLoading(false);

      if (error.code === 'auth/email-already-in-use') {
        setErrors((prev) => ({ ...prev, email: 'An account with this email already exists.' }));
      } else if (error.code === 'auth/invalid-email') {
        setErrors((prev) => ({ ...prev, email: 'Please enter a valid email address.' }));
      } else {
        setErrors((prev) => ({ ...prev, general: error.message || 'Something went wrong. Please try again.' }));
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Create Account</Text>
      <Text style={styles.subtitle}>Join the world of AI-curated fashion</Text>

      {!!errors.general && (
        <View style={styles.errorBox}>
          <Text style={styles.errorBoxText}>{errors.general}</Text>
        </View>
      )}

      <Text style={styles.label}>
        Full Name <Text style={styles.required}>*</Text>
      </Text>
      <TextInput
        style={[styles.input, errors.fullName && styles.inputError]}
        placeholder="Enter your name"
        placeholderTextColor="#999"
        value={fullName}
        onChangeText={(text) => {
          setFullName(text);
          clearFieldError('fullName');
        }}
      />
      {!!errors.fullName && <Text style={styles.fieldError}>{errors.fullName}</Text>}

      <Text style={styles.label}>
        Email Address <Text style={styles.required}>*</Text>
      </Text>
      <TextInput
        style={[styles.input, errors.email && styles.inputError]}
        placeholder="hello@gmail.com"
        placeholderTextColor="#999"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          clearFieldError('email');
        }}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      {!!errors.email && <Text style={styles.fieldError}>{errors.email}</Text>}

      <Text style={styles.label}>
        Password <Text style={styles.required}>*</Text>
      </Text>
      <View style={[styles.passwordRow, errors.password && styles.inputError]}>
        <TextInput
          style={styles.passwordInput}
          placeholder="At least 8 characters"
          placeholderTextColor="#999"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            clearFieldError('password');
          }}
          secureTextEntry={!showPassword}
        />
        <TouchableOpacity
          style={styles.eyeIcon}
          onPress={() => setShowPassword((prev) => !prev)}
        >
          <Ionicons
            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color="#8A6D3B"
          />
        </TouchableOpacity>
      </View>
      {!!errors.password && <Text style={styles.fieldError}>{errors.password}</Text>}

      <Text style={styles.label}>
        Confirm Password <Text style={styles.required}>*</Text>
      </Text>
      <View style={[styles.passwordRow, errors.confirmPassword && styles.inputError]}>
        <TextInput
          style={styles.passwordInput}
          placeholder="Re-enter your password"
          placeholderTextColor="#999"
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            clearFieldError('confirmPassword');
          }}
          secureTextEntry={!showConfirmPassword}
        />
        <TouchableOpacity
          style={styles.eyeIcon}
          onPress={() => setShowConfirmPassword((prev) => !prev)}
        >
          <Ionicons
            name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color="#8A6D3B"
          />
        </TouchableOpacity>
      </View>
      {!!errors.confirmPassword && <Text style={styles.fieldError}>{errors.confirmPassword}</Text>}

      <TouchableOpacity style={styles.button} onPress={handleSignup} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Create Account</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('Login')}>
        <Text style={styles.link}>Already have an account? Sign in</Text>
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
    marginBottom: 24,
    color: '#3A2E2A',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    color: '#3A2E2A',
  },
  subtitle: {
    fontSize: 14,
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
  label: {
    fontSize: 13,
    color: '#3A2E2A',
    marginBottom: 6,
    marginTop: 12,
  },
  required: {
    color: '#D97575',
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
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3E7DE',
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    color: '#3A2E2A',
  },
  eyeIcon: {
    padding: 6,
  },
  button: {
    backgroundColor: '#5C4A42',
    borderRadius: 24,
    paddingVertical: 14,
    marginTop: 24,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  link: {
    marginTop: 20,
    textAlign: 'center',
    color: '#8A6D3B',
    fontSize: 13,
  },
});