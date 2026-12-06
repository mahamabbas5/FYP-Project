import React from 'react';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';

import HomeTab from './screens/HomeTabEnhanced';
import { TryOnTab, StyleTab } from './screens/PlaceholderTabs';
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

export default function MainDrawer() {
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
    >
      <Drawer.Screen name="Home" component={HomeTab} />
      <Drawer.Screen name="Try-On" component={TryOnTab} />
      <Drawer.Screen name="Style" component={StyleTab} />
      <Drawer.Screen name="Vendors" component={VendorsTab} />
      <Drawer.Screen name="Profile" component={ProfileTab} />
    </Drawer.Navigator>
  );
}