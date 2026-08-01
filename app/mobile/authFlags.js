// A simple shared mutable flag — not React state, deliberately.
// App.js's top-level auth listener checks this to decide whether to
// react to a signed-in state. SignupScreen sets it right before creating
// an account (since Firebase auto-signs-in new users) and clears it right
// after signing back out, so the app doesn't briefly flash to Home during
// what should be a "create account, then go back to Login" flow.
export const authFlags = {
  suppressRedirect: false,
};