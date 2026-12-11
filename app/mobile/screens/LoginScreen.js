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
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import { useAuthStatus } from '../AuthContext';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { continueAsGuest } = useAuthStatus();

  // One error slot per field, shown directly under that field, same
  // pattern as SignupScreen — plus a general slot for things not tied
  // to a specific field (e.g. Google sign-in failures).
  const [errors, setErrors] = useState({
    email: '',
    password: '',
    general: '',
  });

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const newErrors = { email: '', password: '', general: '' };
    let isValid = true;

    if (!email.trim()) {
      newErrors.email = 'Please enter your email.';
      isValid = false;
    }

    if (!password) {
      newErrors.password = 'Please enter your password.';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleLogin = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      // No manual navigation here — AuthContext's onAuthStateChanged
      // listener picks up the sign-in, checks profile completeness, and
      // shows the right screen automatically. Avoids a race where this
      // screen might navigate before that check finishes.
      setLoading(false);
    } catch (error) {
      setLoading(false);

      if (
        error.code === 'auth/wrong-password' ||
        error.code === 'auth/invalid-credential' ||
        error.code === 'auth/invalid-login-credentials'
      ) {
        // Deliberately attach this to the password field, not a specific
        // "which one is wrong" message — confirming whether the email is
        // registered is a minor account-enumeration risk.
        setErrors((prev) => ({ ...prev, password: 'Incorrect email or password.' }));
      } else if (error.code === 'auth/user-not-found') {
        setErrors((prev) => ({ ...prev, email: 'No account found with this email.' }));
      } else if (error.code === 'auth/invalid-email') {
        setErrors((prev) => ({ ...prev, email: 'Please enter a valid email address.' }));
      } else if (error.code === 'auth/too-many-requests') {
        setErrors((prev) => ({ ...prev, general: 'Too many attempts. Please wait a moment and try again.' }));
      } else {
        setErrors((prev) => ({ ...prev, general: 'Something went wrong. Please try again.' }));
      }
    }
  };

  // NOTE: signInWithPopup only works on web. On a real phone/native app,
  // Google sign-in needs expo-auth-session + a Google Cloud OAuth client
  // (separate setup) — not built yet. This gets web testing/demo working now.
  const handleGoogleSignIn = async () => {
    setErrors({ email: '', password: '', general: '' });

    if (Platform.OS !== 'web') {
      setErrors((prev) => ({ ...prev, general: 'Google sign-in currently only works in a browser (press "w" in the terminal).' }));
      return;
    }

    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      // Same as email login — AuthContext's listener handles the profile
      // check and routing automatically, including creating a profile row
      // on this user's very first Google sign-in.
      setGoogleLoading(false);
    } catch (error) {
      setGoogleLoading(false);
      if (error.code === 'auth/popup-closed-by-user') {
        return;
      }
      setErrors((prev) => ({ ...prev, general: error.message || 'Google sign-in failed. Please try again.' }));
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Welcome back</Text>
      <Text style={styles.subtitle}>From Design to Drip. Checked.</Text>

      {!!errors.general && (
        <View style={styles.errorBox}>
          <Text style={styles.errorBoxText}>{errors.general}</Text>
        </View>
      )}

      <Text style={styles.label}>
        Email Address <Text style={styles.required}>*</Text>
      </Text>
      <TextInput
        style={[styles.input, errors.email && styles.inputError]}
        placeholder="Email address"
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
          placeholder="Password"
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

      <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
        <Text style={styles.forgotLink}>Forgot password?</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>SIGN IN</Text>
        )}
      </TouchableOpacity>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>OR</Text>
        <View style={styles.dividerLine} />
      </View>

      <TouchableOpacity
        style={styles.googleButton}
        onPress={handleGoogleSignIn}
        disabled={googleLoading}
      >
        {googleLoading ? (
          <ActivityIndicator color="#3A2E2A" />
        ) : (
          <Text style={styles.googleButtonText}>Continue with Google</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('PhoneLogin')}>
        <Text style={styles.link}>Sign in with phone instead</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
        <Text style={styles.link}>
          New to FitCheck? <Text style={styles.linkBold}>Create an account</Text>
        </Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={continueAsGuest}>
        <Text style={styles.guestLink}>Continue as guest</Text>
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
  guestLink: {
    marginTop: 18,
    textAlign: 'center',
    color: '#8A6D3B',
    fontSize: 14,
    fontWeight: '600',
  },
  title: {
    fontSize: 22,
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
  label: {
    fontSize: 13,
    color: '#3A2E2A',
    marginBottom: 6,
    marginTop: 4,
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
    marginBottom: 8,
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
  forgotLink: {
    textAlign: 'right',
    color: '#8A6D3B',
    fontSize: 12,
    marginTop: 8,
    marginBottom: 16,
  },
  button: {
    backgroundColor: '#5C4A42',
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E4D2C4',
  },
  dividerText: {
    marginHorizontal: 10,
    color: '#B0A39B',
    fontSize: 12,
  },
  googleButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4D2C4',
    marginBottom: 8,
  },
  googleButtonText: {
    color: '#3A2E2A',
    fontWeight: '600',
    fontSize: 15,
  },
  link: {
    marginTop: 16,
    textAlign: 'center',
    color: '#7A6F6A',
    fontSize: 13,
  },
  linkBold: {
    color: '#8A6D3B',
    fontWeight: '600',
  },
});