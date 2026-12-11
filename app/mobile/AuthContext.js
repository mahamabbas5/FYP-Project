import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseConfig';
import { authFlags } from './authFlags';
import { fetchMyTailor } from './vendorApi';

// Same rule as the screens: swap for your PC's local IP if testing on a
// real phone instead of a browser.
const API_URL = 'http://localhost:5000';

const AuthContext = createContext(null);

async function fetchOrCreateProfile(currentUser, signal) {
  const idToken = await currentUser.getIdToken();

  const res = await fetch(`${API_URL}/api/users/me`, {
    headers: { Authorization: `Bearer ${idToken}` },
    signal,
  });

  if (res.status === 404) {
    const createRes = await fetch(`${API_URL}/api/users/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ full_name: currentUser.displayName || null }),
      signal,
    });

    if (!createRes.ok) {
      throw new Error('Failed to create profile');
    }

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
  const [accountType, setAccountType] = useState(null);
  const [tailorProfileComplete, setTailorProfileComplete] = useState(null);
  const [sessionBypass, setSessionBypass] = useState(false); // set by "Skip for now"
  const [isGuest, setIsGuest] = useState(false);
  const [loading, setLoading] = useState(true);
  const authCheckId = useRef(0);
  
  useEffect(() => {
  let active = true;
  let currentController = null;

  const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
    currentController?.abort();
    currentController = new AbortController();
    const { signal } = currentController;
    const checkId = ++authCheckId.current;

      if (!active) return;

      if (authFlags.suppressRedirect && currentUser) {
        return;
      }

      setUser(currentUser);
      if (currentUser) setIsGuest(false);
      setSessionBypass(false);
      setLoading(true);

      if (!currentUser) {
        setAccountType('customer');
        setProfileComplete(null);
        setTailorProfileComplete(null);
        setLoading(false);
        return;
      }

      // Keep both destinations unresolved until the account role is known.
      setProfileComplete(null);
      setTailorProfileComplete(null);

      try {
        const profile = await fetchOrCreateProfile(currentUser, signal);

        if (!active || checkId !== authCheckId.current) return;

        const role =
          profile?.account_type === 'tailor' ? 'tailor' : 'customer';

        setAccountType(role);

        if (role === 'tailor') {
          const tailorProfile = await fetchMyTailor({ signal });

          if (!active || checkId !== authCheckId.current) return;

          setTailorProfileComplete(!!tailorProfile);
          setProfileComplete(true);
        } else {
          setTailorProfileComplete(null);
          setProfileComplete(
            !!(profile && profile.city && profile.age)
          );
        }
      } catch (error) {
        if (error?.name === 'AbortError') return;
        if (!active || checkId !== authCheckId.current) return;

        console.error('Profile check failed:', error);

        // Do not assume a customer role when the network/profile check fails.
        setAccountType(null);
        setProfileComplete(null);
        setTailorProfileComplete(null);
      } finally {
        if (active && checkId === authCheckId.current) {
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      authCheckId.current += 1;
      currentController?.abort();
      unsubscribe();
    };
  }, []);


  // Called by ProfileSetupScreen once it successfully saves city/age.
  const markProfileComplete = () => {
  if (accountType === 'tailor') {
    setTailorProfileComplete(true);
  } else {
    setProfileComplete(true);
  }
};

  // Called by ProfileSetupScreen's "Skip for now" — lets the user into
  // the app for this session without marking the profile as permanently
  // complete, so a future fresh login will still offer Profile Setup.
  const bypassProfileSetupForNow = () => setSessionBypass(true);

  // Guest mode: browse without an account.
  const continueAsGuest = () => setIsGuest(true);
  const exitGuest = () => setIsGuest(false);

const showHome =
  !!user &&
  accountType === 'customer' &&
  (profileComplete === true || sessionBypass);

const showProfileSetup =
  !!user &&
  accountType === 'customer' &&
  profileComplete === false &&
  !sessionBypass;

const showTailorSetup =
  !!user &&
  accountType === 'tailor' &&
  tailorProfileComplete === false;

const showTailorDashboard =
  !!user &&
  accountType === 'tailor' &&
  tailorProfileComplete === true;

const stillDeciding =
  loading ||
  (!!user &&
    (accountType === 'tailor'
      ? tailorProfileComplete === null
      : profileComplete === null));

  return (
    <AuthContext.Provider
      value={{
  user,
  accountType,
  showHome,
  showProfileSetup,
  showTailorSetup,
  showTailorDashboard,
  stillDeciding,
  markProfileComplete,
  bypassProfileSetupForNow,
  isGuest: isGuest && !user,
  continueAsGuest,
  exitGuest,
}}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthStatus() {
  return useContext(AuthContext);
}