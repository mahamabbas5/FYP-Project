import React from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthProvider, useAuthStatus } from './AuthContext';
import MainDrawer from './MainDrawer';

import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import ProfileSetupScreen from './screens/ProfileSetupScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import PhoneLoginScreen from './screens/PhoneLoginScreen';
import BodyScanScreen from './screens/BodyScanScreen';

const Stack = createNativeStackNavigator();


function LoadingScreen() {
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#5C4A42" />
    </View>
  );
}

// Reads the routing decision from AuthContext — does NOT make the
// decision itself. This is what eliminates the Home-then-ProfileSetup
// flash: nothing renders until AuthContext has already resolved where
// the user actually belongs.
function Navigation() {
  const { user, showHome, showProfileSetup, stillDeciding } = useAuthStatus();

  if (stillDeciding) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          showHome ? (
            <>
              <Stack.Screen name="MainDrawer" component={MainDrawer} />
              <Stack.Screen name="BodyScan" component={BodyScanScreen} />
            </>
          ) : showProfileSetup ? (
            <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
          ) : (
            <Stack.Screen name="Loading" component={LoadingScreen} />
          )
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="PhoneLogin" component={PhoneLoginScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Navigation />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
  },
});