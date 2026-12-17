import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../firebaseConfig';
import { authFlags } from '../../authFlags';
import { fetchMyTailor } from '../../vendorApi';
import { AuthProvider, useAuthStatus } from '../../AuthContext';

jest.mock('../../vendorApi', () => ({
  fetchMyTailor: jest.fn(),
}));

let authStateListener;
let currentStatus;
let unsubscribe;
let originalFetch;

function AuthStatusProbe() {
  currentStatus = useAuthStatus();
  return null;
}

function createUser(uid) {
  return {
    uid,
    displayName: `User ${uid}`,
    getIdToken: jest.fn().mockResolvedValue(`token-${uid}`),
  };
}

function createResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: jest.fn().mockResolvedValue(body),
  };
}

async function renderAuthProvider() {
  currentStatus = null;
  return render(
    <AuthProvider>
      <AuthStatusProbe />
    </AuthProvider>
  );
}

async function emitAuthState(user) {
  await act(async () => {
    await authStateListener(user);
  });
}

beforeAll(() => {
  originalFetch = global.fetch;
});

beforeEach(() => {
  authStateListener = null;
  currentStatus = null;
  unsubscribe = jest.fn();
  auth.currentUser = null;
  authFlags.suppressRedirect = false;
  global.fetch = jest.fn();

  onAuthStateChanged.mockReset().mockImplementation((_auth, listener) => {
    authStateListener = listener;
    return unsubscribe;
  });
  fetchMyTailor.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  global.fetch = originalFetch;
});

describe('AuthContext', () => {
  test('starts unauthenticated and settles after Firebase emits a signed-out state', async () => {
    await renderAuthProvider();

    expect(currentStatus.user).toBeNull();
    expect(currentStatus.stillDeciding).toBe(true);

    await emitAuthState(null);

    expect(currentStatus.user).toBeNull();
    expect(currentStatus.accountType).toBe('customer');
    expect(currentStatus.isGuest).toBe(false);
    expect(currentStatus.stillDeciding).toBe(false);
  });

  test('updates the context when Firebase emits a signed-in user', async () => {
    const user = createUser('customer-1');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'customer', city: 'Lahore', age: 24 })
    );
    await renderAuthProvider();

    await emitAuthState(user);

    expect(currentStatus.user).toBe(user);
    expect(currentStatus.accountType).toBe('customer');
    expect(currentStatus.stillDeciding).toBe(false);
  });

  test('clears authenticated state when Firebase emits a signed-out user', async () => {
    const user = createUser('customer-2');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'customer', city: 'Karachi', age: 30 })
    );
    await renderAuthProvider();
    await emitAuthState(user);

    await emitAuthState(null);

    expect(currentStatus.user).toBeNull();
    expect(currentStatus.isGuest).toBe(false);
    expect(currentStatus.showHome).toBe(false);
    expect(currentStatus.showProfileSetup).toBe(false);
    expect(currentStatus.stillDeciding).toBe(false);
  });

  test('routes a customer with a complete profile to the customer dashboard', async () => {
    const user = createUser('customer-complete');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'customer', city: 'Islamabad', age: 26 })
    );
    await renderAuthProvider();

    await emitAuthState(user);

    expect(currentStatus.showHome).toBe(true);
    expect(currentStatus.showProfileSetup).toBe(false);
    expect(currentStatus.showTailorSetup).toBe(false);
    expect(currentStatus.showTailorDashboard).toBe(false);
  });

  test('routes a customer without required profile information to Profile Setup', async () => {
    const user = createUser('customer-incomplete');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'customer', city: null, age: null })
    );
    await renderAuthProvider();

    await emitAuthState(user);

    expect(currentStatus.showHome).toBe(false);
    expect(currentStatus.showProfileSetup).toBe(true);
    expect(currentStatus.stillDeciding).toBe(false);
  });

  test('routes a tailor with a completed profile to the tailor dashboard', async () => {
    const user = createUser('tailor-complete');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'tailor' })
    );
    fetchMyTailor.mockResolvedValue({ id: 'tailor-profile' });
    await renderAuthProvider();

    await emitAuthState(user);

    expect(fetchMyTailor).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.anything() })
    );
    expect(currentStatus.accountType).toBe('tailor');
    expect(currentStatus.showTailorDashboard).toBe(true);
    expect(currentStatus.showTailorSetup).toBe(false);
  });

  test('routes a tailor without a completed profile to Tailor Setup', async () => {
    const user = createUser('tailor-incomplete');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'tailor' })
    );
    fetchMyTailor.mockResolvedValue(null);
    await renderAuthProvider();

    await emitAuthState(user);

    expect(currentStatus.showTailorSetup).toBe(true);
    expect(currentStatus.showTailorDashboard).toBe(false);
    expect(currentStatus.stillDeciding).toBe(false);
  });

  test('keeps the destination unresolved when the profile API request fails', async () => {
    const user = createUser('customer-network-error');
    const error = new Error('network unavailable');
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch.mockRejectedValue(error);
    await renderAuthProvider();

    await emitAuthState(user);

    expect(currentStatus.user).toBe(user);
    expect(currentStatus.accountType).toBeNull();
    expect(currentStatus.showHome).toBe(false);
    expect(currentStatus.showProfileSetup).toBe(false);
    expect(currentStatus.stillDeciding).toBe(true);
    expect(consoleError).toHaveBeenCalledWith('Profile check failed:', error);
  });

  test('guest mode does not create an authenticated Firebase user', async () => {
    await renderAuthProvider();
    await emitAuthState(null);

    await act(async () => {
      currentStatus.continueAsGuest();
    });

    expect(currentStatus.user).toBeNull();
    expect(auth.currentUser).toBeNull();
    expect(currentStatus.isGuest).toBe(true);
    expect(onAuthStateChanged).toHaveBeenCalledTimes(1);
  });

  test('clears session-only profile bypass after logout and requires setup on the next login', async () => {
    const firstUser = createUser('customer-bypass');
    const nextUser = createUser('customer-next-session');
    global.fetch.mockResolvedValue(
      createResponse(200, { account_type: 'customer', city: null, age: null })
    );
    await renderAuthProvider();
    await emitAuthState(firstUser);

    await act(async () => {
      currentStatus.bypassProfileSetupForNow();
    });
    expect(currentStatus.showHome).toBe(true);

    await emitAuthState(null);

    expect(currentStatus.user).toBeNull();
    expect(currentStatus.showHome).toBe(false);
    expect(currentStatus.showProfileSetup).toBe(false);

    await emitAuthState(nextUser);

    expect(currentStatus.showHome).toBe(false);
    expect(currentStatus.showProfileSetup).toBe(true);
  });

  test('ignores a stale profile response after a newer auth state aborts it', async () => {
    let resolveStaleResponse;
    const staleUser = createUser('stale-tailor');
    const currentUser = createUser('current-customer');
    global.fetch
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStaleResponse = resolve;
          })
      )
      .mockResolvedValueOnce(
        createResponse(200, {
          account_type: 'customer',
          city: 'Rawalpindi',
          age: 28,
        })
      );
    await renderAuthProvider();

    let staleAuthChange;
    await act(() => {
      staleAuthChange = authStateListener(staleUser);
    });
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });
    const staleSignal = global.fetch.mock.calls[0][1].signal;

    await emitAuthState(currentUser);

    expect(staleSignal.aborted).toBe(true);
    expect(currentStatus.user).toBe(currentUser);
    expect(currentStatus.accountType).toBe('customer');
    expect(currentStatus.showHome).toBe(true);

    await act(async () => {
      resolveStaleResponse(
        createResponse(200, { account_type: 'tailor' })
      );
      await staleAuthChange;
    });

    expect(currentStatus.user).toBe(currentUser);
    expect(currentStatus.accountType).toBe('customer');
    expect(currentStatus.showHome).toBe(true);
    expect(fetchMyTailor).not.toHaveBeenCalled();
  });
});
