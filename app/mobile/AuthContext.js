import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseConfig';
import { authFlags } from './authFlags';

// Same rule as the screens: swap for your PC's local IP if testing on a
// real phone instead of a browser.
const API_URL = 'http://localhost:5000';

const AuthContext = createContext(null);

async function fetchOrCreateProfile(currentUser) {
  const idToken = await currentUser.getIdToken();

  const res = await fetch(`${API_URL}/api/users/me`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (res.status === 404) {
    // No row yet — happens on a user's very first Google/Phone sign-in,
    // since those don't go through the Signup screen. Create one now.
    const createRes = await fetch(`${API_URL}/api/users/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ full_name: currentUser.displayName || null }),
    });
    return createRes.json();
  }

  if (!res.ok) throw new Error('Failed to load profile');
  return res.json();
}

// This provider is the ONLY place that decides Home vs. ProfileSetup.
// Screens no longer make that call themselves — they just sign the user
// in and let this listener react, which avoids ever briefly showing the
// wrong screen while a completeness check is still in flight.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profileComplete, setProfileComplete] = useState(null); // null = "don't know yet"
  const [sessionBypass, setSessionBypass] = useState(false); // set by "Skip for now"
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (authFlags.suppressRedirect && currentUser) {
        // Signup screen is mid create-then-signout flow — ignore this
        // transient signed-in state entirely.
        return;
      }

      setUser(currentUser);
      setSessionBypass(false);

      if (currentUser) {
        setProfileComplete(null); // triggers the loading screen while we check
        try {
          const profile = await fetchOrCreateProfile(currentUser);
          setProfileComplete(!!(profile && profile.city && profile.age));
        } catch (error) {
          console.error('Profile check failed:', error);
          setProfileComplete(true); // fail open rather than trap the user
        }
      } else {
        setProfileComplete(null);
      }

      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Called by ProfileSetupScreen once it successfully saves city/age.
  const markProfileComplete = () => setProfileComplete(true);

  // Called by ProfileSetupScreen's "Skip for now" — lets the user into
  // the app for this session without marking the profile as permanently
  // complete, so a future fresh login will still offer Profile Setup.
  const bypassProfileSetupForNow = () => setSessionBypass(true);

  const showHome = !!user && (profileComplete === true || sessionBypass);
  const showProfileSetup = !!user && profileComplete === false && !sessionBypass;
  const stillDeciding = loading || (!!user && profileComplete === null);

  return (
    <AuthContext.Provider
      value={{ user, showHome, showProfileSetup, stillDeciding, markProfileComplete, bypassProfileSetupForNow }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthStatus() {
  return useContext(AuthContext);
}