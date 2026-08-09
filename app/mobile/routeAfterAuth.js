// Shared across LoginScreen (email + Google) and PhoneLoginScreen so all
// three sign-in methods make the same decision the same way: check whether
// this user's profile (city + age) is already filled in. If it is, they've
// completed setup before — send them to Home. If not, send them to
// ProfileSetup. This runs on every successful sign-in, not just the first
// one, since the client has no other way to know if this is a returning
// user without asking the backend.

const API_URL = 'http://localhost:5000';

export async function routeAfterAuth(idToken, navigation, options = {}) {
  const { ensureProfileRow = false, fullName = null } = options;

  try {
    let profile;

    if (ensureProfileRow) {
      // Google / Phone sign-in: there may be no row yet for this user at
      // all, so upsert one (creates it on first sign-in, updates
      // last_login_at on every subsequent one) and use the row it returns.
      const res = await fetch(`${API_URL}/api/users/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ full_name: fullName }),
      });
      if (!res.ok) throw new Error('Failed to sync profile with server');
      profile = await res.json();
    } else {
      // Email/password login: the row should already exist from Signup.
      const res = await fetch(`${API_URL}/api/users/me`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.status === 404) {
        // Edge case — no row exists yet (e.g. account created directly in
        // Firebase Console rather than through our Signup screen). Create
        // a minimal one rather than leaving the user stuck.
        const createRes = await fetch(`${API_URL}/api/users/profile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ full_name: fullName }),
        });
        profile = await createRes.json();
      } else if (!res.ok) {
        throw new Error('Failed to load profile from server');
      } else {
        profile = await res.json();
      }
    }

    const isComplete = !!(profile && profile.city && profile.age);
    navigation.replace(isComplete ? 'Home' : 'ProfileSetup');
  } catch (error) {
    // Fail safe rather than trapping the user on a blank/broken screen —
    // log it for debugging, but still let them into the app.
    console.error('routeAfterAuth failed:', error);
    navigation.replace('Home');
  }
}