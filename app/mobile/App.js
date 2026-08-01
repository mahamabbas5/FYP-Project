import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './firebaseConfig';
import { authFlags } from './authFlags';

import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import ProfileSetupScreen from './screens/ProfileSetupScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import PhoneLoginScreen from './screens/PhoneLoginScreen';

const Stack = createNativeStackNavigator();

// Same API_URL rule as the other screens — swap for your PC's local IP
// if testing on a real phone instead of a browser.
const API_URL = 'http://localhost:5000';

// Temporary placeholder — Module 1's real "success" state.
// This gets replaced once Module 2 (body analysis) / the real
// home/dashboard screen (Figure 14.3) is built.
function HomeScreen({ navigation }) {
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      // No manual navigation needed — the onAuthStateChanged listener
      // in App() below detects the sign-out and switches back to Login automatically.
    } catch (error) {
      Alert.alert('Logout failed', error.message);
    }
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOut(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const response = await fetch(`${API_URL}/api/auth/logout-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) throw new Error('Failed to revoke sessions');

      // Revoking tokens server-side doesn't sign this current session out
      // immediately client-side — so we also sign out locally right away.
      await signOut(auth);
    } catch (error) {
      setLoggingOut(false);
      Alert.alert('Something went wrong', error.message);
    }
  };

  return (
    <View style={styles.homeContainer}>
      <Text style={styles.homeText}>You're logged in 🎉</Text>
      <Text style={styles.homeSubtext}>This is a placeholder Home screen.</Text>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutButtonText}>Log Out</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.logoutAllButton}
        onPress={handleLogoutAllDevices}
        disabled={loggingOut}
      >
        {loggingOut ? (
          <ActivityIndicator color="#8A6D3B" />
        ) : (
          <Text style={styles.logoutAllButtonText}>Log Out of All Devices</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

function LoadingScreen() {
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#5C4A42" />
    </View>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    // Firebase automatically persists the session in the browser/device.
    // This listener fires once on app launch with whatever session already
    // exists (or null), and again any time sign-in/sign-out happens.
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (authFlags.suppressRedirect && currentUser) {
        // Ignore the transient signed-in state Firebase creates right
        // after account creation — SignupScreen is mid-flow and will
        // sign back out deliberately in a moment.
        return;
      }
      setUser(currentUser);
      setCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  if (checkingAuth) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          // Signed in — go straight to Home, skip Login entirely
          <Stack.Screen name="Home" component={HomeScreen} />
        ) : (
          // Not signed in — show the full auth flow
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="PhoneLogin" component={PhoneLoginScreen} />
          </>
        )}
        {/* Available regardless of auth state, since a freshly signed-up
            or freshly-verified user lands here before hitting Home */}
        <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  homeContainer: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  homeText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#3A2E2A',
  },
  homeSubtext: {
    fontSize: 14,
    color: '#7A6F6A',
    marginTop: 8,
    marginBottom: 32,
  },
  logoutButton: {
    backgroundColor: '#5C4A42',
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
    marginBottom: 12,
    width: '100%',
    maxWidth: 320,
  },
  logoutButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  logoutAllButton: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  logoutAllButtonText: {
    color: '#8A6D3B',
    fontSize: 13,
  },
});