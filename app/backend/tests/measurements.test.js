const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createHarness, validMeasurementBody } = require('./helpers');

const authHeader = { Authorization: 'Bearer valid-test-token' };

function queryRows(handler) {
  return createHarness(async (call) => ({ rows: await handler(call) }));
}

function savedMeasurement() {
  return {
    id: 501,
    user_id: 42,
    height_cm: '170',
    body_shape: 'Hourglass',
    skin_tone: 'Medium',
  };
}

test('measurement endpoints reject missing and invalid Firebase tokens', async (t) => {
  const harness = queryRows(() => []);
  t.mock.method(console, 'error', () => {});

  const missing = await request(harness.app)
    .post('/api/measurements')
    .send(validMeasurementBody());
  const invalid = await request(harness.app)
    .post('/api/measurements')
    .set('Authorization', 'Bearer invalid-test-token')
    .send(validMeasurementBody());

  assert.equal(missing.status, 401);
  assert.deepEqual(missing.body, { error: 'No token provided' });
  assert.equal(invalid.status, 401);
  assert.deepEqual(invalid.body, { error: 'Invalid token' });
  assert.equal(harness.calls.length, 0);
});

test('POST /api/measurements saves a scan for the authenticated user', async () => {
  const harness = queryRows((call) => {
    if (call.text.includes('SELECT id FROM users')) return [{ id: 42 }];
    if (call.text.includes('SELECT body_shape')) return [];
    if (call.text.includes('INSERT INTO body_measurements')) return [savedMeasurement()];
    throw new Error(`Unexpected query: ${call.text}`);
  });

  const response = await request(harness.app)
    .post('/api/measurements')
    .set(authHeader)
    .send(validMeasurementBody());

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    ...savedMeasurement(),
    body_shape_stability_note: null,
  });
  assert.equal(harness.calls.length, 3);
  assert.deepEqual(harness.calls[0].values, ['customer-test-uid']);
  assert.deepEqual(harness.calls[1].values, [42]);
  assert.deepEqual(harness.calls[2].values, [
    42, 170, 65, 40, 40, 100, 80, 100, 'Hourglass', 'Medium',
  ]);
});

test('POST /api/measurements returns 404 when the user profile is missing', async () => {
  const harness = queryRows(() => []);

  const response = await request(harness.app)
    .post('/api/measurements')
    .set(authHeader)
    .send(validMeasurementBody());

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'User profile not found' });
  assert.equal(harness.calls.length, 1);
});

test('POST /api/measurements returns 500 when PostgreSQL fails', async (t) => {
  const harness = createHarness(async () => {
    throw new Error('Test-only database failure');
  });
  t.mock.method(console, 'error', () => {});

  const response = await request(harness.app)
    .post('/api/measurements')
    .set(authHeader)
    .send(validMeasurementBody());

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { error: 'Failed to save measurements' });
});

test('POST /api/measurements keeps the previous shape when proportions are consistent', async () => {
  const previous = {
    body_shape: 'Hourglass',
    shoulder_width_cm: 40,
    hip_width_cm: 40,
    bust_circumference_cm: 100,
    waist_circumference_cm: 80,
    hip_circumference_cm: 100,
  };
  const harness = queryRows((call) => {
    if (call.text.includes('SELECT id FROM users')) return [{ id: 42 }];
    if (call.text.includes('SELECT body_shape')) return [previous];
    if (call.text.includes('INSERT INTO body_measurements')) return [savedMeasurement()];
    throw new Error(`Unexpected query: ${call.text}`);
  });

  const response = await request(harness.app)
    .post('/api/measurements')
    .set(authHeader)
    .send(validMeasurementBody({ body_shape: 'Pear' }));

  assert.equal(response.status, 200);
  assert.equal(harness.calls[2].values[8], 'Hourglass');
  assert.match(response.body.body_shape_stability_note, /kept your previous body-shape category/);
});

test('needs_recapture keeps a previous shape despite changed proportions', async () => {
  const harness = queryRows((call) => {
    if (call.text.includes('SELECT id FROM users')) return [{ id: 42 }];
    if (call.text.includes('SELECT body_shape')) {
      return [{
        body_shape: 'Hourglass',
        shoulder_width_cm: 40,
        hip_width_cm: 40,
        bust_circumference_cm: 100,
        waist_circumference_cm: 80,
        hip_circumference_cm: 100,
      }];
    }
    if (call.text.includes('INSERT INTO body_measurements')) return [savedMeasurement()];
    throw new Error(`Unexpected query: ${call.text}`);
  });

  const response = await request(harness.app)
    .post('/api/measurements')
    .set(authHeader)
    .send(validMeasurementBody({
      body_shape: 'Pear',
      hip_circumference_cm: 130,
      needs_recapture: true,
    }));

  assert.equal(response.status, 200);
  assert.equal(harness.calls[2].values[8], 'Hourglass');
  assert.match(response.body.body_shape_stability_note, /Scan quality was uncertain/);
  assert.equal(harness.calls[2].text.includes('needs_recapture'), false);
});

test('needs_recapture leaves the shape unconfirmed when no previous shape exists', async () => {
  const harness = queryRows((call) => {
    if (call.text.includes('SELECT id FROM users')) return [{ id: 42 }];
    if (call.text.includes('SELECT body_shape')) return [];
    if (call.text.includes('INSERT INTO body_measurements')) return [savedMeasurement()];
    throw new Error(`Unexpected query: ${call.text}`);
  });

  const response = await request(harness.app)
    .post('/api/measurements')
    .set(authHeader)
    .send(validMeasurementBody({ needs_recapture: true }));

  assert.equal(response.status, 200);
  assert.equal(harness.calls[2].values[8], null);
  assert.match(response.body.body_shape_stability_note, /could not confirm a body-shape category/);
});

test('GET /api/measurements/me returns the authenticated user’s latest scan', async () => {
  const latest = savedMeasurement();
  const harness = queryRows((call) => {
    if (call.text.includes('SELECT id FROM users')) return [{ id: 42 }];
    if (call.text.includes('SELECT * FROM body_measurements')) return [latest];
    throw new Error(`Unexpected query: ${call.text}`);
  });

  const response = await request(harness.app)
    .get('/api/measurements/me')
    .set(authHeader);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, latest);
  assert.deepEqual(harness.calls.map((call) => call.values), [
    ['customer-test-uid'],
    [42],
  ]);
});

test('GET /api/measurements/me returns 404 when the profile is missing', async () => {
  const harness = queryRows(() => []);

  const response = await request(harness.app)
    .get('/api/measurements/me')
    .set(authHeader);

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'User profile not found' });
});

test('GET /api/measurements/me returns 404 when no scan exists', async () => {
  const harness = queryRows((call) => {
    if (call.text.includes('SELECT id FROM users')) return [{ id: 42 }];
    if (call.text.includes('SELECT * FROM body_measurements')) return [];
    throw new Error(`Unexpected query: ${call.text}`);
  });

  const response = await request(harness.app)
    .get('/api/measurements/me')
    .set(authHeader);

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'No measurements found for this user' });
});

test('GET /api/measurements/me returns 500 when PostgreSQL fails', async (t) => {
  const harness = createHarness(async () => {
    throw new Error('Test-only database failure');
  });
  t.mock.method(console, 'error', () => {});

  const response = await request(harness.app)
    .get('/api/measurements/me')
    .set(authHeader);

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { error: 'Failed to load measurements' });
});
