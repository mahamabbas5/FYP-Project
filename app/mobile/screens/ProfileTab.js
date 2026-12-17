import React, { useEffect, useState } from 'react';
import {View,Text,TouchableOpacity,StyleSheet,ActivityIndicator,ScrollView,TextInput,} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import { notify } from '../vendorApi';
import { useAuthStatus } from '../AuthContext';

const API_URL = 'http://localhost:5000';

export default function ProfileTab() {
  const { isGuest, exitGuest } = useAuthStatus();
  const [loggingOut, setLoggingOut] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [styleDNA, setStyleDNA] = useState(null);
  const [editing, setEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAge, setEditAge] = useState('');

  useEffect(() => {
    let isActive = true;

    const loadProfile = async () => {
        if (isGuest) {
          if (isActive) setProfileLoading(false);
          return;
        }
      const currentUser = auth.currentUser;
      if (!currentUser) {
        if (isActive) {
          setProfileLoading(false);
          setProfileError('Please sign in again to view your profile.');
        }
        return;
      }

      try {
        const idToken = await currentUser.getIdToken();
        const response = await fetch(`${API_URL}/api/users/me`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });

        if (!response.ok) {
          throw new Error(response.status === 404
            ? 'Profile details have not been saved yet.'
            : 'Could not load profile details. Please try again.');
        }

        const data = await response.json();
        if (isActive) {
          setProfile(data);
          setProfileError('');
        }

        // A user may not have completed a body scan yet; that is not a profile error.
        try {
          const measurementsResponse = await fetch(`${API_URL}/api/measurements/me`, {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (measurementsResponse.ok) {
            const latestScan = await measurementsResponse.json();
            if (isActive) setStyleDNA(latestScan);
          }
        } catch (measurementError) {
          console.warn('Could not load Style DNA:', measurementError);
        }
      } catch (error) {
        if (isActive) setProfileError(error.message || 'Could not load profile details.');
      } finally {
        if (isActive) setProfileLoading(false);
      }
    };

    loadProfile();
    return () => { isActive = false; };
  }, [isGuest]);

  const handleEditProfile = () => {
    setEditName(profile?.full_name || auth.currentUser?.displayName || '');
    setEditCity(profile?.city || '');
    setEditAge(profile?.age != null ? String(profile.age) : '');
    setEditing(true);
  };

  const handleSaveProfile = async () => {
  const parsedAge = Number(editAge);

  if (!editName.trim()) {
    notify('Missing name', 'Please enter your name.');
    return;
  }

  if (!editCity.trim()) {
    notify('Missing city', 'Please enter your city.');
    return;
  }

  if (!editAge.trim() || !Number.isInteger(parsedAge) || parsedAge < 13 || parsedAge > 100) {
    notify('Invalid age', 'Please enter an age between 13 and 100.');
    return;
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    notify('Session expired', 'Please sign in again.');
    return;
  }

  setSavingProfile(true);

  try {
    const idToken = await currentUser.getIdToken();

    const response = await fetch(`${API_URL}/api/users/profile`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        full_name: editName.trim(),
        city: editCity.trim(),
        age: parsedAge,
      }),
    });

    if (!response.ok) {
      throw new Error('Could not save your profile. Please try again.');
    }

    const updatedProfile = await response.json();
      setProfile(updatedProfile);
      setEditing(false);
      notify('Profile updated', 'Your profile details have been saved.');
    } catch (error) {
      notify('Save failed', error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      notify('Logout failed', error.message);
    }
  };

  const handleLogoutAllDevices = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      notify('Session expired', 'Please sign in again.');
      return;
    }

    setLoggingOut(true);
    try {
      const idToken = await currentUser.getIdToken();
      const response = await fetch(`${API_URL}/api/auth/logout-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) throw new Error('Failed to revoke sessions');
      await signOut(auth);
    } catch (error) {
      setLoggingOut(false);
      notify('Something went wrong', error.message);
    }
  };
    if (isGuest) {
      return (
        <View style={styles.container}>
          <View style={styles.avatarPlaceholder}>
            <Ionicons name="person-outline" size={36} color="#8A6D3B" />
          </View>

          <Text style={styles.name}>Browsing as Guest</Text>
          <Text style={styles.email}>
            Create an account to save your profile and measurements.
          </Text>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={exitGuest}
          >
            <Text style={styles.logoutButtonText}>Sign In or Create Account</Text>
          </TouchableOpacity>
        </View>
      );
    }

  const identifier = auth.currentUser?.email || auth.currentUser?.phoneNumber || 'FitCheck User';
  const displayName = profile?.full_name || auth.currentUser?.displayName || identifier;
  const city = profile?.city || 'Not added';
  const age = profile?.age !== null && profile?.age !== undefined ? String(profile.age) : 'Not added';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.avatarPlaceholder}>
        <Ionicons name="person" size={36} color="#8A6D3B" />
      </View>

      <Text style={styles.name}>{displayName}</Text>
      <Text style={styles.email}>{identifier}</Text>
      <View style={styles.styleLevelBadge}>
        <Ionicons name="checkmark-circle" size={12} color="#8A6D3B" />
        <Text style={styles.styleLevelText}>STYLE LEVEL: NEW</Text>
      </View>

      <Text style={styles.sectionTitle}>Personal Details</Text>
      {!editing && !profileLoading && (
        <TouchableOpacity
          style={styles.editProfileButton}
          onPress={handleEditProfile}
        >
          <Ionicons name="create-outline" size={18} color="#8A6D3B" />
          <Text style={styles.editProfileButtonText}>Edit Profile</Text>
        </TouchableOpacity>
      )}
      {profileLoading ? (
        <ActivityIndicator color="#8A6D3B" style={styles.profileLoader} />
      ) : (
        <>
          {!!profileError && <Text style={styles.profileError}>{profileError}</Text>}
          {editing ? (
  <View style={styles.detailsCard}>
    <Text style={styles.detailLabel}>FULL NAME</Text>
    <TextInput
      style={styles.editInput}
      value={editName}
      onChangeText={setEditName}
      placeholder="Enter your name"
      placeholderTextColor="#8A7F72"
    />

    <Text style={styles.detailLabel}>CITY</Text>
      <TextInput
        style={styles.editInput}
        value={editCity}
        onChangeText={setEditCity}
        placeholder="Enter your city"
        placeholderTextColor="#8A7F72"
      />

      <Text style={styles.detailLabel}>AGE</Text>
      <TextInput
        style={styles.editInput}
        value={editAge}
        onChangeText={setEditAge}
        placeholder="Enter your age"
        placeholderTextColor="#8A7F72"
        keyboardType="number-pad"
        maxLength={3}
      />

      <TouchableOpacity
        style={styles.saveProfileButton}
        onPress={handleSaveProfile}
        disabled={savingProfile}
      >
        {savingProfile ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.logoutButtonText}>Save Changes</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.cancelEditButton}
        onPress={() => setEditing(false)}
        disabled={savingProfile}
      >
        <Text style={styles.cancelEditButtonText}>Cancel</Text>
      </TouchableOpacity>
    </View>
  ) : (
          <View style={styles.detailsCard}>
            <View style={styles.detailRow}>
              <View style={styles.detailIcon}>
                <Ionicons name="location-outline" size={19} color="#8A6D3B" />
              </View>
              <View style={styles.detailTextWrap}>
                <Text style={styles.detailLabel}>CITY</Text>
                <Text style={styles.detailValue}>{city}</Text>
              </View>
            </View>
            <View style={styles.detailDivider} />
            <View style={styles.detailRow}>
              <View style={styles.detailIcon}>
                <Ionicons name="calendar-outline" size={19} color="#8A6D3B" />
              </View>
              <View style={styles.detailTextWrap}>
                <Text style={styles.detailLabel}>AGE</Text>
                <Text style={styles.detailValue}>{age}</Text>
              </View>
            </View>
          </View>
        )}
        </>
      )}

      <Text style={styles.sectionTitle}>Style DNA</Text>
      <View style={styles.dnaRow}>
        <View style={styles.dnaCard}>
          <Text style={styles.dnaLabel}>SKIN TONE</Text>
          <Text style={styles.dnaValue}>{styleDNA?.skin_tone || 'Not set'}</Text>
        </View>
        <View style={styles.dnaCard}>
          <Ionicons name="body" size={18} color="#8A7F72" />
          <Text style={styles.dnaLabel}>BODY SHAPE</Text>
          <Text style={styles.dnaValue}>{styleDNA?.body_shape || 'Not set'}</Text>
        </View>
      </View>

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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#FBF1EA',
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 24,
    paddingBottom: 24,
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
    marginBottom: 4,
    textAlign: 'center',
  },
  email: {
    fontSize: 12,
    color: '#7A6F6A',
    marginBottom: 8,
  },
  styleLevelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3E7DE',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 24,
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
    marginTop: 4,
  },
  detailsCard: {
    width: '100%',
    backgroundColor: '#F3E7DE',
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#E4D2C4',
    marginBottom: 20,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FBF1EA',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  detailTextWrap: { flex: 1 },
  detailLabel: {
    fontSize: 10,
    color: '#8A7F72',
    letterSpacing: 0.6,
  },
  detailValue: {
    fontSize: 14,
    color: '#3A2E2A',
    fontWeight: '600',
    marginTop: 3,
  },
  detailDivider: { height: 1, backgroundColor: '#E4D2C4' },
  profileLoader: { marginVertical: 20 },
  profileError: {
    color: '#A23B3B',
    fontSize: 12,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  dnaRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 20,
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
  editProfileButton: {
  flexDirection: 'row',
  alignItems: 'center',
  alignSelf: 'flex-end',
  marginBottom: 12,
  gap: 6,
},

editProfileButtonText: {
  color: '#8A6D3B',
  fontSize: 14,
  fontWeight: '600',
},

editInput: {
  width: '100%',
  backgroundColor: '#FBF1EA',
  borderWidth: 1,
  borderColor: '#E4D2C4',
  borderRadius: 10,
  paddingHorizontal: 12,
  paddingVertical: 10,
  color: '#3A2E2A',
  fontSize: 14,
  marginTop: 6,
  marginBottom: 14,
},

saveProfileButton: {
  backgroundColor: '#5C4A42',
  borderRadius: 24,
  paddingVertical: 13,
  alignItems: 'center',
  marginTop: 8,
},

cancelEditButton: {
  paddingVertical: 12,
  alignItems: 'center',
},

cancelEditButtonText: {
  color: '#8A6D3B',
  fontSize: 14,
  fontWeight: '600',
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
    marginBottom: 8,
  },
  logoutAllButtonText: {
    color: '#8A6D3B',
    fontSize: 13,
  },
});
