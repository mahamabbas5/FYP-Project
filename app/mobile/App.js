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
import TailorProfileSetupScreen from './screens/TailorProfileSetupScreen';
import TailorDashboardScreen from './screens/TailorDashboardScreen';
import VendorDetailScreen from './screens/VendorDetailScreen';
import VendorMapScreen from './screens/VendorMapScreen';

const Stack = createNativeStackNavigator();

const stackHeaderOptions = {
  headerShown: true,
  headerTintColor: '#5C4A42',
  headerStyle: { backgroundColor: '#FBF1EA' },
  headerShadowVisible: false,
};

// React Navigation uses this config to keep Chrome's address bar/history
// synchronized with in-app navigation on Expo Web.
const linking = {
  prefixes: [],
  config: {
    screens: {
      MainDrawer: {
        path: '',
        screens: {
          Home: '',
          'Try-On': 'try-on',
          Style: 'style',
          Vendors: 'vendors',
          Profile: 'profile',
        },
      },
      BodyScan: 'body-measurements',
      Login: 'login',
      Signup: 'signup',
      ForgotPassword: 'forgot-password',
      PhoneLogin: 'phone-login',
      ProfileSetup: 'profile-setup',
    },
  },
};

function LoadingScreen() {
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#5C4A42" />
    </View>
  );
}

// Wait until AuthContext resolves the user's destination before rendering navigation.
function Navigation() {
  const {
    user,
    isGuest,
    showHome,
    showProfileSetup,
    showTailorSetup,
    showTailorDashboard,
    stillDeciding,
  } = useAuthStatus();

  if (stillDeciding) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer linking={linking}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user || isGuest ? (
          showTailorSetup ? (
            <Stack.Screen
              name="TailorProfile"
              component={TailorProfileSetupScreen}
              options={{
                ...stackHeaderOptions,
                title: 'Edit Boutique Profile',
              }}
            />
          ) : showTailorDashboard ? (
            <>
              <Stack.Screen
                name="TailorDashboard"
                component={TailorDashboardScreen}
              />
              <Stack.Screen
                name="TailorProfile"
                component={TailorProfileSetupScreen}
                options={{
                  ...stackHeaderOptions,
                  title: 'Edit Boutique Profile',
                }}
              />
              <Stack.Screen
                name="VendorDetail"
                component={VendorDetailScreen}
                options={{
                  ...stackHeaderOptions,
                  title: 'Tailor Details',
                }}
              />
            </>
          ) : (isGuest || showHome) ? (
            <>
              <Stack.Screen name="MainDrawer" component={MainDrawer} />
              <Stack.Screen
                name="BodyScan"
                component={BodyScanScreen}
                options={{
                  ...stackHeaderOptions,
                  title: 'Body Measurements',
                  headerBackTitle: 'Dashboard',
                }}
              />
              <Stack.Screen
                name="VendorDetail"
                component={VendorDetailScreen}
                options={{
                  ...stackHeaderOptions,
                  title: 'Tailor Details',
                }}
              />
              <Stack.Screen
                name="VendorMap"
                component={VendorMapScreen}
                options={{
                  ...stackHeaderOptions,
                  title: 'Tailor Map',
                }}
              />
            </>
          ) : showProfileSetup ? (
            <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
          ) : (
            <Stack.Screen name="Loading" component={LoadingScreen} />
          )
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen
              name="Signup"
              component={SignupScreen}
              options={{
                ...stackHeaderOptions,
                title: 'Create Account',
              }}
            />
            <Stack.Screen
              name="ForgotPassword"
              component={ForgotPasswordScreen}
              options={{
                ...stackHeaderOptions,
                title: 'Reset Password',
              }}
            />
            <Stack.Screen
              name="PhoneLogin"
              component={PhoneLoginScreen}
              options={{
                ...stackHeaderOptions,
                title: 'Phone Login',
              }}
            />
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
