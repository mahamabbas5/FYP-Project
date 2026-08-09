import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

function ComingSoonTab({ title, moduleNote }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{moduleNote}</Text>
    </View>
  );
}

export function TryOnTab() {
  return (
    <ComingSoonTab
      title="Virtual Try-On"
      moduleNote="Coming soon — Module 3 (Computer Vision & Virtual Try-On)"
    />
  );
}

export function StyleTab() {
  return (
    <ComingSoonTab
      title="Style"
      moduleNote="Coming soon — Fashion Recommendation & AI Sketch modules"
    />
  );
}

export function VendorsTab() {
  return (
    <ComingSoonTab
      title="Vendors"
      moduleNote="Coming soon — Module 8 (Tailor Discovery)"
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#3A2E2A',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    color: '#7A6F6A',
    textAlign: 'center',
  },
});