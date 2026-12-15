import React from 'react';
import { Platform } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from '../../firebaseConfig';
import { useAuthStatus } from '../../AuthContext';
import LoginScreen from '../../screens/LoginScreen';

jest.mock('../../AuthContext', () => ({
  useAuthStatus: jest.fn(),
}));

const navigation = {
  navigate: jest.fn(),
};

const continueAsGuest = jest.fn();

async function renderLoginScreen() {
  return render(<LoginScreen navigation={navigation} />);
}

async function enterCredentials(screen, email = 'person@example.com', password = 'Password123') {
  await fireEvent.changeText(screen.getByPlaceholderText('Email address'), email);
  await fireEvent.changeText(screen.getByPlaceholderText('Password'), password);
}

function getTextContent(instance) {
  return instance.children
    .map((child) =>
      typeof child === 'string' ? child : getTextContent(child)
    )
    .join('');
}

function countNodesOfType(node, type) {
  if (!node || typeof node !== 'object') return 0;

  return (
    (node.type === type ? 1 : 0) +
    (node.children || []).reduce(
      (count, child) => count + countNodesOfType(child, type),
      0
    )
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  signInWithEmailAndPassword.mockReset().mockResolvedValue({});
  useAuthStatus.mockReturnValue({ continueAsGuest });
});

describe('LoginScreen', () => {
  test('renders the login form and available actions', async () => {
    const screen = await renderLoginScreen();

    expect(screen.getByText('FitCheck')).toBeTruthy();
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(screen.getByPlaceholderText('Email address')).toBeTruthy();
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
    expect(screen.getByText('SIGN IN')).toBeTruthy();
    expect(screen.getByText('Continue with Google')).toBeTruthy();
    expect(screen.getByText('Continue as guest')).toBeTruthy();
  });

  test('shows required errors and does not call Firebase when fields are empty', async () => {
    const screen = await renderLoginScreen();

    await fireEvent.press(screen.getByText('SIGN IN'));

    expect(screen.getByText('Please enter your email.')).toBeTruthy();
    expect(screen.getByText('Please enter your password.')).toBeTruthy();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  test('shows the invalid email message returned from Firebase', async () => {
    signInWithEmailAndPassword.mockRejectedValue({ code: 'auth/invalid-email' });
    const screen = await renderLoginScreen();
    await enterCredentials(screen, 'not-an-email');

    await fireEvent.press(screen.getByText('SIGN IN'));

    expect(await screen.findByText('Please enter a valid email address.')).toBeTruthy();
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
      auth,
      'not-an-email',
      'Password123'
    );
  });

  test('passes valid credentials to Firebase sign-in', async () => {
    const screen = await renderLoginScreen();
    await enterCredentials(screen, 'person@example.com', 'Password123');

    await fireEvent.press(screen.getByText('SIGN IN'));

    await waitFor(() => {
      expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
        auth,
        'person@example.com',
        'Password123'
      );
    });
  });

  test('shows a generic incorrect-credentials error for password failures', async () => {
    signInWithEmailAndPassword.mockRejectedValue({ code: 'auth/wrong-password' });
    const screen = await renderLoginScreen();
    await enterCredentials(screen);

    await fireEvent.press(screen.getByText('SIGN IN'));

    expect(await screen.findByText('Incorrect email or password.')).toBeTruthy();
  });

  test('shows the account-not-found message', async () => {
    signInWithEmailAndPassword.mockRejectedValue({ code: 'auth/user-not-found' });
    const screen = await renderLoginScreen();
    await enterCredentials(screen);

    await fireEvent.press(screen.getByText('SIGN IN'));

    expect(await screen.findByText('No account found with this email.')).toBeTruthy();
  });

  test('toggles password visibility', async () => {
    const screen = await renderLoginScreen();
    const passwordInput = screen.getByPlaceholderText('Password');

    expect(passwordInput.props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByText('eye-off-outline'));

    expect(screen.getByPlaceholderText('Password').props.secureTextEntry).toBe(false);

    await fireEvent.press(screen.getByText('eye-outline'));

    expect(screen.getByPlaceholderText('Password').props.secureTextEntry).toBe(true);
  });

  test('shows a loading indicator while Firebase sign-in is pending', async () => {
    let resolveSignIn;
    signInWithEmailAndPassword.mockReturnValue(
      new Promise((resolve) => {
        resolveSignIn = resolve;
      })
    );
    const screen = await renderLoginScreen();
    await enterCredentials(screen);

    const signInButton = screen.root
      .queryAll((instance) => typeof instance.props.onClick === 'function')
      .find((instance) => getTextContent(instance) === 'SIGN IN');
    expect(signInButton).toBeDefined();

    await fireEvent(signInButton, 'click', {});

    expect(screen.queryByText('SIGN IN')).toBeNull();
    expect(countNodesOfType(screen.toJSON(), 'ActivityIndicator')).toBe(1);

    await act(async () => {
      resolveSignIn({});
    });
    expect(await screen.findByText('SIGN IN')).toBeTruthy();
  });

  test('continues as a guest when the guest action is selected', async () => {
    const screen = await renderLoginScreen();

    await fireEvent.press(screen.getByText('Continue as guest'));

    expect(continueAsGuest).toHaveBeenCalledTimes(1);
  });

  test('navigates to signup', async () => {
    const screen = await renderLoginScreen();

    await fireEvent.press(screen.getByText('New to FitCheck? Create an account'));

    expect(navigation.navigate).toHaveBeenCalledWith('Signup');
  });

  test('navigates to forgot password', async () => {
    const screen = await renderLoginScreen();

    await fireEvent.press(screen.getByText('Forgot password?'));

    expect(navigation.navigate).toHaveBeenCalledWith('ForgotPassword');
  });

  test('shows the browser-only Google sign-in message on native platforms', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');

    try {
      const screen = await renderLoginScreen();

      await fireEvent.press(screen.getByText('Continue with Google'));

      expect(
        await screen.findByText(
          'Google sign-in currently only works in a browser (press "w" in the terminal).'
        )
      ).toBeTruthy();
      expect(GoogleAuthProvider).not.toHaveBeenCalled();
      expect(signInWithPopup).not.toHaveBeenCalled();
    } finally {
      platform.restore();
    }
  });
});
