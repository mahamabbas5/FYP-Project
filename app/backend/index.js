const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const twilio = require('twilio');

// Test numbers — skip real Twilio SMS entirely and always use a fixed
// code. Add as many as your team needs; no Twilio verification, no
// trial-account restrictions, no cost. Same idea as Firebase's own
// built-in test numbers, just implemented ourselves since we're not
// using Firebase's phone auth anymore.
const TEST_PHONE_NUMBERS = {
  '+923001234567': '123456',
  '+923009999999': '111111',
};

function createApp({ pool, firebaseAuth, twilioClient }) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Middleware: verify Firebase ID token sent from the mobile app
  async function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'No token provided' });

    const token = authHeader.split(' ')[1];
    try {
      const decoded = await firebaseAuth.verifyIdToken(token);
      req.user = decoded;
      next();
    } catch (err) {
      res.status(401).json({ error: 'Invalid token' });
    }
  }

  // Health check — quick way to confirm the server is alive
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Create or update profile after signup/login

  app.post('/api/users/profile', verifyToken, async (req, res) => {
    const { full_name, city, age, profile_photo_url, account_type } = req.body;
    const firebase_uid = req.user.uid;
    const email = req.user.email || null;

    // Only allow these two account types.
    if (account_type !== undefined && !['customer', 'tailor'].includes(account_type)) {
      return res.status(400).json({ error: 'Invalid account type' });
    }

    try {
      const result = await pool.query(
        `INSERT INTO users (
           firebase_uid, email, full_name, city, age,
           profile_photo_url, last_login_at, account_type
         )
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
         ON CONFLICT (firebase_uid)
         DO UPDATE SET
           full_name = COALESCE($3, users.full_name),
           city = COALESCE($4, users.city),
           age = COALESCE($5, users.age),
           profile_photo_url = COALESCE($6, users.profile_photo_url),
           last_login_at = NOW()
         RETURNING *`,
        [firebase_uid, email, full_name, city, age, profile_photo_url, account_type || 'customer']
      );

      res.json(result.rows[0]);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  });


  // Logout from all devices — revokes every refresh token for this user.
  // The current session's ID token stays valid until it naturally expires
  // (usually up to 1 hour), which is why the client also calls signOut()
  // locally right after this, rather than relying on revocation alone.
  app.post('/api/auth/logout-all', verifyToken, async (req, res) => {
    try {
      await firebaseAuth.revokeRefreshTokens(req.user.uid);
      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to revoke sessions' });
    }
  });

  // Send an OTP via Twilio — bypasses Firebase's built-in phone auth
  // entirely, which requires a paid Blaze plan for real SMS delivery.
  app.post('/api/auth/phone/send-otp', async (req, res) => {
    const { phoneNumber } = req.body;
    if (!phoneNumber || !phoneNumber.startsWith('+')) {
      return res.status(400).json({ error: 'Phone number must include country code, e.g. +923001234567' });
    }

    // Test numbers bypass Twilio entirely — free, unlimited, no SMS sent.
    if (TEST_PHONE_NUMBERS[phoneNumber]) {
      const otpCode = TEST_PHONE_NUMBERS[phoneNumber];
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      try {
        await pool.query(
          'INSERT INTO phone_otps (phone_number, otp_code, expires_at) VALUES ($1, $2, $3)',
          [phoneNumber, otpCode, expiresAt]
        );
        return res.json({ success: true });
      } catch (err) {
        console.error(err);
        return res.status(500).json({ error: 'Failed to send verification code' });
      }
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minute expiry

    try {
      await pool.query(
        'INSERT INTO phone_otps (phone_number, otp_code, expires_at) VALUES ($1, $2, $3)',
        [phoneNumber, otpCode, expiresAt]
      );

      await twilioClient.messages.create({
        body: `Your FitCheck verification code is: ${otpCode}`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: phoneNumber,
      });

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to send verification code' });
    }
  });

  // Verify the OTP, then get-or-create a Firebase user for this phone
  // number and issue a custom token. The client uses that token with
  // signInWithCustomToken() to complete a real Firebase sign-in — so
  // everything downstream (AuthContext, session persistence, the users
  // table) works exactly the same as email/Google sign-in.
  app.post('/api/auth/phone/verify-otp', async (req, res) => {
    const { phoneNumber, otpCode } = req.body;
    if (!phoneNumber || !otpCode) {
      return res.status(400).json({ error: 'Phone number and code are required' });
    }

    try {
      const result = await pool.query(
        `SELECT * FROM phone_otps
         WHERE phone_number = $1 AND otp_code = $2 AND expires_at > NOW()
         ORDER BY created_at DESC LIMIT 1`,
        [phoneNumber, otpCode]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'Invalid or expired code' });
      }

      // Clean up used codes for this number so they can't be replayed
      await pool.query('DELETE FROM phone_otps WHERE phone_number = $1', [phoneNumber]);

      let firebaseUser;
      try {
        firebaseUser = await firebaseAuth.getUserByPhoneNumber(phoneNumber);
      } catch (err) {
        // No existing Firebase user for this number — create one
        firebaseUser = await firebaseAuth.createUser({ phoneNumber });
      }

      const customToken = await firebaseAuth.createCustomToken(firebaseUser.uid);
      res.json({ customToken });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Verification failed' });
    }
  });

  // Compare body proportions, rather than raw centimetres, so small scan-to-scan
  // measurement noise does not immediately change a user's body-shape category.
  function proportionsAreConsistent(current, previous, tolerance = 0.05) {
    const ratios = [
      [current.bust_circumference_cm, current.hip_circumference_cm,
        previous.bust_circumference_cm, previous.hip_circumference_cm],
      [current.waist_circumference_cm, current.hip_circumference_cm,
        previous.waist_circumference_cm, previous.hip_circumference_cm],
      [current.shoulder_width_cm, current.hip_width_cm,
        previous.shoulder_width_cm, previous.hip_width_cm],
    ];

    return ratios.every(([currentTop, currentBase, previousTop, previousBase]) => {
      const values = [currentTop, currentBase, previousTop, previousBase].map(Number);
      if (values.some((value) => !Number.isFinite(value) || value <= 0)) return false;
      const currentRatio = values[0] / values[1];
      const previousRatio = values[2] / values[3];
      return Math.abs(currentRatio - previousRatio) <= tolerance;
    });
  }

  // Save a new body measurement scan for the logged-in user.
  app.post('/api/measurements', verifyToken, async (req, res) => {
    const {
      height_cm, weight_kg, shoulder_width_cm,
      hip_width_cm, bust_circumference_cm, waist_circumference_cm,
      hip_circumference_cm, body_shape, skin_tone, needs_recapture,
    } = req.body;

    try {
      const userResult = await pool.query(
        'SELECT id FROM users WHERE firebase_uid = $1',
        [req.user.uid]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User profile not found' });
      }

      const userId = userResult.rows[0].id;
      const previousResult = await pool.query(
        `SELECT body_shape, shoulder_width_cm, hip_width_cm,
                bust_circumference_cm, waist_circumference_cm, hip_circumference_cm
         FROM body_measurements
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId]
      );
      const previous = previousResult.rows[0] || null;

      let stableBodyShape = body_shape || null;
      let bodyShapeStabilityNote = null;

      // A low-quality scan must not replace a previously accepted classification.
      if (needs_recapture) {
        stableBodyShape = previous && previous.body_shape ? previous.body_shape : null;
        bodyShapeStabilityNote = previous && previous.body_shape
          ? 'Scan quality was uncertain, so your previous body-shape result was kept. Retake both photos in a clear, consistent pose.'
          : 'Scan quality was uncertain, so FitCheck could not confirm a body-shape category. Retake both photos in a clear, consistent pose.';
      } else if (
        previous && previous.body_shape && stableBodyShape &&
        stableBodyShape !== previous.body_shape &&
        proportionsAreConsistent({
          shoulder_width_cm, hip_width_cm, bust_circumference_cm,
          waist_circumference_cm, hip_circumference_cm,
        }, previous)
      ) {
        stableBodyShape = previous.body_shape;
        bodyShapeStabilityNote = 'Your measured proportions are close to your previous scan, so FitCheck kept your previous body-shape category to avoid changes caused by photo-angle variation.';
      }

      const result = await pool.query(
        `INSERT INTO body_measurements
          (user_id, height_cm, weight_kg, shoulder_width_cm, hip_width_cm,
           bust_circumference_cm, waist_circumference_cm, hip_circumference_cm,
           body_shape, skin_tone)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [userId, height_cm, weight_kg, shoulder_width_cm, hip_width_cm,
          bust_circumference_cm, waist_circumference_cm, hip_circumference_cm,
          stableBodyShape, skin_tone || null]
      );

      res.json({ ...result.rows[0], body_shape_stability_note: bodyShapeStabilityNote });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to save measurements' });
    }
  });

  // Get the logged-in user's most recent measurement scan.
  app.get('/api/measurements/me', verifyToken, async (req, res) => {
    try {
      const userResult = await pool.query(
        'SELECT id FROM users WHERE firebase_uid = $1',
        [req.user.uid]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User profile not found' });
      }

      const userId = userResult.rows[0].id;

      const result = await pool.query(
        `SELECT * FROM body_measurements
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'No measurements found for this user' });
      }

      res.json(result.rows[0]);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to load measurements' });
    }
  });

  // Get logged-in user's profile
  app.get('/api/users/me', verifyToken, async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT * FROM users WHERE firebase_uid = $1',
        [req.user.uid]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
      res.json(result.rows[0]);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  });
  // Module 8 - Tailor Discovery routes
  app.use('/api/vendors', require('./vendors.routes')({ pool, verifyToken }));
  app.use('/api/tailor', require('./tailor.routes')({ pool, verifyToken }));

  return app;
}

function startServer() {
  require('dotenv').config();
  const serviceAccount = require(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
  initializeApp({
    credential: cert(serviceAccount)
  });

  const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  const app = createApp({ pool, firebaseAuth: getAuth(), twilioClient });
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

if (require.main === module) startServer();

module.exports = { createApp };