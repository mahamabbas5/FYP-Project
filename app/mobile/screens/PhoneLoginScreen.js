import React, { useState, useEffect } from 'react';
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
import { RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import { notify } from '../vendorApi';

// NOTE: This screen currently only works on WEB (npx expo start, press 'w').
// It uses Firebase's browser-based invisible reCAPTCHA, which needs a real
// DOM. On a real phone via Expo Go, phone auth needs a different native
// setup (a custom dev build) — that's a separate piece of work, not a bug
// if it doesn't work there yet.

export default function PhoneLoginScreen({ navigation }) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [loading, setLoading] = useState(false);

  // Set up the invisible reCAPTCHA once, only on web, only once.
  useEffect(() => {
    if (Platform.OS === 'web' && !window.recaptchaVerifier) {
      window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
      });
    }
  }, []);

  const handleSendOtp = async () => {
    if (Platform.OS !== 'web') {
      notify(
        'Web only for now',
        'Phone sign-in currently only works when testing in a browser (press "w" in the terminal). Native phone support needs a custom dev build — separate task.'
      );
      return;
    }

    if (!phoneNumber || phoneNumber.length < 10) {
      notify('Invalid number', 'Please enter a valid phone number with country code, e.g. +923001234567');
      return;
    }

    setLoading(true);
    try {
      const result = await signInWithPhoneNumber(auth, phoneNumber, window.recaptchaVerifier);
      setConfirmationResult(result);
      setLoading(false);
      notify('Code sent', 'Check your phone for the verification code.');
    } catch (error) {
      setLoading(false);
      notify('Failed to send code', error.message);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.length < 6) {
      notify('Invalid code', 'Please enter the 6-digit code you received.');
      return;
    }

    setLoading(true);
    try {
      await confirmationResult.confirm(otp);
      // AuthContext's listener handles routing and profile-row creation
      // automatically, same as the other sign-in methods.
      setLoading(false);
    } catch (error) {
      setLoading(false);
      let message = 'Invalid or expired code. Please try again.';
      if (error.code === 'auth/invalid-verification-code') {
        message = 'That code is incorrect.';
      }
      notify('Verification failed', message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Required invisible container for the web reCAPTCHA to attach to */}
      <div id="recaptcha-container"></div>

      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Sign in with phone</Text>

      {!confirmationResult ? (
        <>
          <Text style={styles.subtitle}>
            Enter your number with country code (e.g. +923001234567)
          </Text>
          <TextInput
            style={styles.input}
            placeholder="+923001234567"
            placeholderTextColor="#999"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
          />
          <TouchableOpacity style={styles.button} onPress={handleSendOtp} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Send Code</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={styles.subtitle}>Enter the 6-digit code sent to {phoneNumber}</Text>
          <TextInput
            style={styles.input}
            placeholder="123456"
            placeholderTextColor="#999"
            value={otp}
            onChangeText={setOtp}
            keyboardType="number-pad"
            maxLength={6}
          />
          <TouchableOpacity style={styles.button} onPress={handleVerifyOtp} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Verify & Continue</Text>}
          </TouchableOpacity>
        </>
      )}

      <TouchableOpacity onPress={() => navigation.navigate('Login')}>
        <Text style={styles.link}>Back to Sign In</Text>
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
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    color: '#7A6F6A',
    marginBottom: 20,
    lineHeight: 19,
  },
  input: {
    backgroundColor: '#F3E7DE',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#3A2E2A',
    marginBottom: 14,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#5C4A42',
    borderRadius: 24,
    paddingVertical: 14,
    marginTop: 8,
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
    color: '#7A6F6A',
    fontSize: 13,
  },
});