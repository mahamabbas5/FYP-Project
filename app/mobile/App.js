import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ProfileSetupScreen from './screens/ProfileSetupScreen';
import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import PhoneLoginScreen from './screens/PhoneLoginScreen';


const Stack = createNativeStackNavigator();

// Temporary placeholder — Module 1's real "success" state.
// This gets replaced once Module 2 (body analysis) / the real
// home/dashboard screen (Figure 14.3) is built.
function HomeScreen() {
  return (
    <View style={styles.homeContainer}>
      <Text style={styles.homeText}>You're logged in 🎉</Text>
      <Text style={styles.homeSubtext}>This is a placeholder Home screen.</Text>
    </View>
  );
}

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="PhoneLogin" component={PhoneLoginScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  homeContainer: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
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
  },
});