const { createApp } = require('../index');

function createHarness(queryHandler = async () => ({ rows: [] })) {
  const calls = [];
  const pool = {
    async query(text, values) {
      const call = { text, values, index: calls.length };
      calls.push(call);
      return queryHandler(call);
    },
  };
  const firebaseAuth = {
    async verifyIdToken(token) {
      if (token !== 'valid-test-token') {
        throw new Error('Invalid test token');
      }
      return { uid: 'customer-test-uid', email: 'customer@example.test' };
    },
    async revokeRefreshTokens() {
      throw new Error('Unexpected Firebase call in tests');
    },
    async getUserByPhoneNumber() {
      throw new Error('Unexpected Firebase call in tests');
    },
    async createUser() {
      throw new Error('Unexpected Firebase call in tests');
    },
    async createCustomToken() {
      throw new Error('Unexpected Firebase call in tests');
    },
  };
  const twilioClient = {
    messages: {
      async create() {
        throw new Error('Unexpected Twilio call in tests');
      },
    },
  };

  return {
    app: createApp({ pool, firebaseAuth, twilioClient }),
    calls,
  };
}

function validMeasurementBody(overrides = {}) {
  return {
    height_cm: 170,
    weight_kg: 65,
    shoulder_width_cm: 40,
    hip_width_cm: 40,
    bust_circumference_cm: 100,
    waist_circumference_cm: 80,
    hip_circumference_cm: 100,
    body_shape: 'Hourglass',
    skin_tone: 'Medium',
    needs_recapture: false,
    ...overrides,
  };
}

module.exports = { createHarness, validMeasurementBody };
