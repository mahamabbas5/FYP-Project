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

// Restricted to Gmail addresses only, per product decision.
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;

// At least 8 characters, one uppercase, one lowercase, one number.
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

// Letters and spaces only, up to 20 characters — no digits or symbols.
const FULL_NAME_REGEX = /^[A-Za-z\s]{1,20}$/;
const FULL_NAME_MAX_LENGTH = 20;

// Simple strength scale used only to give the user feedback as they type —
// separate from PASSWORD_REGEX above, which is the actual hard requirement
// enforced on submit. A password can be "weak" by this scale but still
// pass the hard requirement, or vice versa — this is just a visual nudge.
function getPasswordStrength(password) {
  if (!password) return null;

  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return 'weak';
  if (score <= 4) return 'medium';
  return 'strong';
}

const STRENGTH_CONFIG = {
  weak: { label: 'Weak', color: '#D97575', width: '33%' },
  medium: { label: 'Medium', color: '#D9A34E', width: '66%' },
  strong: { label: 'Strong', color: '#5FA872', width: '100%' },
};

export default function SignupScreen({ navigation }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [accountType, setAccountType] = useState('customer');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);

  const [errors, setErrors] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    general: '',
  });

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const passwordStrength = getPasswordStrength(password);

  const validate = () => {
    const newErrors = { fullName: '', email: '', password: '', confirmPassword: '', general: '' };
    let isValid = true;

    if (!fullName.trim()) {
      newErrors.fullName = 'Please enter your name.';
      isValid = false;
    } else if (!FULL_NAME_REGEX.test(fullName.trim())) {
      newErrors.fullName = `Name must be letters only (no numbers or symbols), up to ${FULL_NAME_MAX_LENGTH} characters.`;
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
        body: JSON.stringify({
          full_name: fullName.trim(),
          account_type: accountType,
        }),
        });

        if (!response.ok) {
          throw new Error('Failed to create profile on server');
        }

      await signOut(auth);
      authFlags.suppressRedirect = false;

      setLoading(false);
      setAccountCreated(true); // shows the success screen below, replacing the form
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

  if (accountCreated) {
    return (
      <View style={styles.container}>
        <Text style={styles.brand}>FitCheck</Text>
        <Text style={styles.title}>Account created successfully 🎉</Text>
        <Text style={styles.subtitle}>
          Your account is ready. Please log in with the credentials you just created.
        </Text>

        <TouchableOpacity style={styles.button} onPress={() => navigation.replace('Login')}>
          <Text style={styles.buttonText}>Continue to Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Create Account</Text>
      <Text style={styles.subtitle}>Join the world of AI-curated fashion</Text>
      <Text style={styles.label}>I want to join as:</Text>

        <View style={styles.roleContainer}>
          <TouchableOpacity
            style={[
              styles.roleButton,
              accountType === 'customer' && styles.roleButtonSelected,
            ]}
            onPress={() => setAccountType('customer')}
          >
            <Text
              style={[
                styles.roleText,
                accountType === 'customer' && styles.roleTextSelected,
              ]}
            >
              Customer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.roleButton,
              accountType === 'tailor' && styles.roleButtonSelected,
            ]}
            onPress={() => setAccountType('tailor')}
          >
            <Text
              style={[
                styles.roleText,
                accountType === 'tailor' && styles.roleTextSelected,
              ]}
            >
              Tailor
            </Text>
          </TouchableOpacity>
        </View>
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
        maxLength={FULL_NAME_MAX_LENGTH}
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

      {!!passwordStrength && !errors.password && (
        <View style={styles.strengthContainer}>
          <View style={styles.strengthTrack}>
            <View
              style={[
                styles.strengthFill,
                {
                  width: STRENGTH_CONFIG[passwordStrength].width,
                  backgroundColor: STRENGTH_CONFIG[passwordStrength].color,
                },
              ]}
            />
          </View>
          <Text style={[styles.strengthLabel, { color: STRENGTH_CONFIG[passwordStrength].color }]}>
            {STRENGTH_CONFIG[passwordStrength].label}
          </Text>
        </View>
      )}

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
    lineHeight: 20,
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
  roleContainer: {
  flexDirection: 'row',
  gap: 12,
  marginTop: 8,
},
roleButton: {
  flex: 1,
  paddingVertical: 12,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: '#D8C5B8',
  alignItems: 'center',
  backgroundColor: '#F3E7DE',
},
roleButtonSelected: {
  backgroundColor: '#5C4A42',
  borderColor: '#5C4A42',
},
roleText: {
  color: '#5C4A42',
  fontSize: 14,
  fontWeight: '600',
},
roleTextSelected: {
  color: '#FFFFFF',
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
  strengthContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginLeft: 4,
  },
  strengthTrack: {
    flex: 1,
    height: 4,
    backgroundColor: '#E4D2C4',
    borderRadius: 2,
    overflow: 'hidden',
    marginRight: 8,
  },
  strengthFill: {
    height: '100%',
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 50,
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