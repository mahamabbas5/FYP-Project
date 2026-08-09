import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { auth } from '../firebaseConfig';

const API_URL = 'http://localhost:5000';

export default function ProfileTab() {
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      await signOut(auth);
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
      await signOut(auth);
    } catch (error) {
      setLoggingOut(false);
      Alert.alert('Something went wrong', error.message);
    }
  };

  const identifier = auth.currentUser?.email || auth.currentUser?.phoneNumber || 'FitCheck User';
  const displayName = auth.currentUser?.displayName || identifier;

  return (
    <View style={styles.container}>
      <View style={styles.avatarPlaceholder}>
        <Ionicons name="person" size={36} color="#8A6D3B" />
      </View>

      <Text style={styles.name}>{displayName}</Text>
      <View style={styles.styleLevelBadge}>
        <Ionicons name="checkmark-circle" size={12} color="#8A6D3B" />
        <Text style={styles.styleLevelText}>STYLE LEVEL: NEW</Text>
      </View>

      <Text style={styles.sectionTitle}>Style DNA</Text>
      <View style={styles.dnaRow}>
        <View style={styles.dnaCard}>
          <Text style={styles.dnaLabel}>SKIN TONE</Text>
          <Text style={styles.dnaValue}>Not set</Text>
        </View>
        <View style={styles.dnaCard}>
          <Ionicons name="body" size={18} color="#8A7F72" />
          <Text style={styles.dnaLabel}>BODY SHAPE</Text>
          <Text style={styles.dnaValue}>Not set</Text>
        </View>
      </View>

      <View style={styles.spacer} />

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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FBF1EA',
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 24,
  },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#F3E7DE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E4D2C4',
  },
  name: {
    fontSize: 20,
    fontWeight: '700',
    color: '#3A2E2A',
    marginBottom: 8,
  },
  styleLevelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3E7DE',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 32,
    gap: 5,
  },
  styleLevelText: {
    fontSize: 10,
    color: '#8A6D3B',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  sectionTitle: {
    alignSelf: 'flex-start',
    fontSize: 15,
    fontWeight: '700',
    color: '#3A2E2A',
    marginBottom: 12,
  },
  dnaRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 12,
  },
  dnaCard: {
    flex: 1,
    backgroundColor: '#F3E7DE',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4D2C4',
  },
  dnaLabel: {
    fontSize: 10,
    color: '#8A7F72',
    marginTop: 6,
    letterSpacing: 0.5,
  },
  dnaValue: {
    fontSize: 13,
    color: '#3A2E2A',
    fontWeight: '600',
    marginTop: 4,
  },
  spacer: {
    flex: 1,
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
    marginBottom: 24,
  },
  logoutAllButtonText: {
    color: '#8A6D3B',
    fontSize: 13,
  },
});