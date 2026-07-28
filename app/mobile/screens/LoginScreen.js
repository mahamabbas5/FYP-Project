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
} from 'react-native';
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../firebaseConfig';

// If testing on a real phone via Expo Go, 'localhost' will NOT work —
// use your PC's local network IP instead, e.g. http://192.168.1.5:5000
const API_URL = 'http://localhost:5000';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Missing info', 'Please enter both email and password.');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setLoading(false);
      navigation.replace('Home');
    } catch (error) {
      setLoading(false);
      let message = 'Something went wrong. Please try again.';
      if (
        error.code === 'auth/wrong-password' ||
        error.code === 'auth/user-not-found' ||
        error.code === 'auth/invalid-credential'
      ) {
        message = 'Incorrect email or password.';
      }
      Alert.alert('Sign in failed', message);
    }
  };

  // NOTE: signInWithPopup only works on web. On a real phone/native app,
  // Google sign-in needs expo-auth-session + a Google Cloud OAuth client
  // (separate setup) — not built yet. This gets web testing/demo working now.
  const handleGoogleSignIn = async () => {
    if (Platform.OS !== 'web') {
      Alert.alert(
        'Web only for now',
        'Google sign-in currently only works when testing in a browser (press "w" in the terminal). Native support needs separate OAuth client setup.'
      );
      return;
    }

    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();

      // Create/update the profile row so a first-time Google user
      // gets a row in our own users table too, same as email signup.
      const response = await fetch(`${API_URL}/api/users/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ full_name: result.user.displayName || null }),
      });

      if (!response.ok) {
        throw new Error('Failed to sync profile with server');
      }

      setGoogleLoading(false);
      navigation.replace('Home');
    } catch (error) {
      setGoogleLoading(false);
      if (error.code === 'auth/popup-closed-by-user') {
        // User just closed the Google popup — not a real error, stay silent
        return;
      }
      Alert.alert('Google sign-in failed', error.message);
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

      <TextInput
        style={styles.input}
        placeholder="Email address"
        placeholderTextColor="#999"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />

      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor="#999"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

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
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    color: '#3A2E2A',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    color: '#7A6F6A',
    marginBottom: 28,
  },
  input: {
    backgroundColor: '#F3E7DE',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#3A2E2A',
    marginBottom: 14,
  },
  forgotLink: {
    textAlign: 'right',
    color: '#8A6D3B',
    fontSize: 12,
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