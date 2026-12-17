import React from 'react';
import {
  createDrawerNavigator,
  DrawerContentScrollView,
  DrawerItemList,
} from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, TouchableOpacity } from 'react-native';
import { signOut } from 'firebase/auth';
import { auth } from './firebaseConfig';
import { useAuthStatus } from './AuthContext';

import HomeTab from './screens/HomeTabEnhanced';
import { TryOnTab } from './screens/PlaceholderTabs';
import GlamBotScreen from './screens/GlamBotScreen';
import VendorsTab from './screens/VendorsTab';
import ProfileTab from './screens/ProfileTab';
 
const Drawer = createDrawerNavigator();

const ICONS = {
  Home: 'home',
  'Try-On': 'shirt',
  Style: 'sparkles',
  Vendors: 'storefront',
  Profile: 'person',
};

function CustomDrawerContent(props) {
  const { handleLogout } = props;

  return (
    <View style={{ flex: 1, backgroundColor: '#FBF1EA' }}>
      <DrawerContentScrollView
        {...props}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <DrawerItemList {...props} />
      </DrawerContentScrollView>

      <TouchableOpacity
        onPress={handleLogout}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 16,
          marginHorizontal: 12,
          marginBottom: 20,
          borderRadius: 12,
          backgroundColor: '#F3E7DE',
        }}
      >
        <Ionicons name="log-out-outline" size={22} color="#5C4A42" />
        <Text style={{ marginLeft: 12, color: '#5C4A42', fontWeight: '600' }}>
          Log Out
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function MainDrawer() {
  const { isGuest, exitGuest } = useAuthStatus();

  const handleLogout = async () => {
    if (isGuest) {
      exitGuest();
      return;
    }

    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };
  return (
    <Drawer.Navigator
      screenOptions={({ route }) => ({
        headerShown: true,
        headerStyle: { backgroundColor: '#FBF1EA' },
        headerTintColor: '#3A2E2A',
        headerTitle: 'FitCheck',
        drawerActiveTintColor: '#5C4A42',
        drawerInactiveTintColor: '#7A6F6A',
        drawerActiveBackgroundColor: '#F3E7DE',
        drawerStyle: { backgroundColor: '#FBF1EA', width: 260 },
        sceneContainerStyle: { backgroundColor: '#FBF1EA' },
        drawerIcon: ({ color, size }) => (
          <Ionicons name={ICONS[route.name]} size={size} color={color} />
        ),
      })}
      drawerContent={(props) => (
        <CustomDrawerContent
          {...props}
          handleLogout={handleLogout}
        />
      )}
    >
      <Drawer.Screen name="Home" component={HomeTab} />
      <Drawer.Screen name="Try-On" component={TryOnTab} />
      <Drawer.Screen name="Style" component={GlamBotScreen} />
      <Drawer.Screen name="Vendors" component={VendorsTab} />
      <Drawer.Screen name="Profile" component={ProfileTab} />
    </Drawer.Navigator>
  );
}