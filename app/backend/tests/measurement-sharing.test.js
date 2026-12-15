const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createHarness } = require('./helpers');

const authHeader = { Authorization: 'Bearer valid-test-token' };
const vendor = { id: 9, phone: '+923001234567', verified: true };
const requestRecord = { id: 71, created_at: '2026-01-01T00:00:00.000Z' };
const sharedMeasurements = {
  height_cm: 170,
  shoulder_width_cm: 40,
  hip_width_cm: 40,
  bust_circumference_cm: 100,
  waist_circumference_cm: 80,
};

function createContactHarness({ measurements = null, vendorRow = vendor } = {}) {
  const harness = createHarness(async (call) => {
    if (call.text.includes('SELECT v.id, v.phone, v.verified')) {
      return { rows: vendorRow ? [vendorRow] : [] };
    }
    if (call.text.includes('FROM body_measurements b JOIN users')) {
      return { rows: measurements ? [measurements] : [] };
    }
    if (call.text.includes('INSERT INTO vendor_requests')) {
      return { rows: [requestRecord] };
    }
    throw new Error(`Unexpected query: ${call.text}`);
  });
  return harness;
}

test('vendor contact opts out of measurement lookup by default', async () => {
  const harness = createContactHarness();

  const response = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({});

  assert.equal(response.status, 200);
  assert.equal(response.body.shared_measurements, false);
  assert.equal(response.body.phone, vendor.phone);
  assert.equal(harness.calls.length, 2);
  assert.equal(harness.calls.some((call) => call.text.includes('FROM body_measurements')), false);
  assert.equal(harness.calls[1].values[5], null);
});

test('vendor contact includes the latest scan only when measurements are opted in', async () => {
  const harness = createContactHarness({ measurements: sharedMeasurements });

  const response = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({ share_measurements: true });

  assert.equal(response.status, 200);
  assert.equal(response.body.shared_measurements, true);
  assert.deepEqual(harness.calls[1].values, ['customer-test-uid']);
  assert.deepEqual(harness.calls[2].values, [
    9,
    'customer-test-uid',
    'contact',
    '',
    null,
    sharedMeasurements,
  ]);
});

test('vendor contact reports no measurements shared when the user has no scan', async () => {
  const harness = createContactHarness();

  const response = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({ share_measurements: true });

  assert.equal(response.status, 200);
  assert.equal(response.body.shared_measurements, false);
  assert.equal(harness.calls.length, 3);
  assert.equal(harness.calls[2].values[5], null);
});

test('vendor contact preserves existing request validation responses', async () => {
  const harness = createContactHarness();

  const invalidType = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({ request_type: 'unknown' });
  const missingBrief = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({ request_type: 'design' });

  assert.equal(invalidType.status, 400);
  assert.deepEqual(invalidType.body, { error: 'Invalid request_type' });
  assert.equal(missingBrief.status, 400);
  assert.deepEqual(missingBrief.body, { error: 'A saved sketch/design brief is required' });
  assert.equal(harness.calls.length, 0);
});

test('vendor contact returns 404 for an unknown vendor', async () => {
  const harness = createContactHarness({ vendorRow: null });

  const response = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({});

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'Vendor not found' });
});

test('vendor contact returns 500 when PostgreSQL fails', async (t) => {
  const harness = createHarness(async () => {
    throw new Error('Test-only database failure');
  });
  t.mock.method(console, 'error', () => {});

  const response = await request(harness.app)
    .post('/api/vendors/9/contact')
    .set(authHeader)
    .send({});

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { error: 'Failed to send request' });
});

test('tailor requests return only requests for the authenticated tailor, including shared measurements', async () => {
  const sharedRequest = {
    id: 71,
    request_type: 'contact',
    measurements_shared: sharedMeasurements,
    customer_name: 'Test Customer',
  };
  const harness = createHarness(async (call) => ({
    rows: call.text.includes('FROM vendor_requests q') ? [sharedRequest] : [],
  }));

  const response = await request(harness.app)
    .get('/api/tailor/requests')
    .set(authHeader);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, [sharedRequest]);
  assert.deepEqual(harness.calls[0].values, ['customer-test-uid']);
});
