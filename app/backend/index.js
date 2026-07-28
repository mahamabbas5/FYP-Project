require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const serviceAccount = require(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);

initializeApp({
  credential: cert(serviceAccount)
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const app = express();
app.use(cors());
app.use(express.json());

// Middleware: verify Firebase ID token sent from the mobile app
async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No token provided' });

  const token = authHeader.split(' ')[1];
  try {
    const decoded = await getAuth().verifyIdToken(token);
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
  const { full_name, city, age, profile_photo_url } = req.body;
  const firebase_uid = req.user.uid;
  const email = req.user.email || null;

  try {
    const result = await pool.query(
      `INSERT INTO users (firebase_uid, email, full_name, city, age, profile_photo_url, last_login_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (firebase_uid)
       DO UPDATE SET full_name = $3, city = $4, age = $5, profile_photo_url = $6, last_login_at = NOW()
       RETURNING *`,
      [firebase_uid, email, full_name, city, age, profile_photo_url]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Get logged-in user's profile
// Logout from all devices — revokes every refresh token for this user.
// The current session's ID token stays valid until it naturally expires
// (usually up to 1 hour), which is why the client also calls signOut()
// locally right after this, rather than relying on revocation alone.
app.post('/api/auth/logout-all', verifyToken, async (req, res) => {
  try {
    await getAuth().revokeRefreshTokens(req.user.uid);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to revoke sessions' });
  }
});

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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));