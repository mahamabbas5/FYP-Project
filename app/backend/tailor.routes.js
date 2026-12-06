// Tailor registration API. Mounted in index.js:
//   app.use('/api/tailor', require('./tailor.routes')({ pool, verifyToken }));
// A tailor account saves ONE profile (tailor_profiles) and we upsert ONE Module 8 vendors row for it.
const express = require('express');

const CITY_CENTERS = {
  islamabad: [33.6844, 73.0479], rawalpindi: [33.5973, 73.0479], lahore: [31.5204, 74.3587],
  karachi: [24.8607, 67.0011], faisalabad: [31.4504, 73.1350],
};
const CITY_NAMES = { islamabad: 'Islamabad', rawalpindi: 'Rawalpindi', lahore: 'Lahore', karachi: 'Karachi', faisalabad: 'Faisalabad' };
const SPECS = ['shalwar kameez', 'lehenga', 'bridal', 'gharara', 'abaya', 'western', 'alterations'];
const MAX_KM_FROM_CITY_CENTER = 70;

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371, p = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * p) / 2) ** 2 +
            Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(((lng2 - lng1) * p) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Returns { error } or { value }. This is the ELIGIBILITY rule: a tailor is listed only if all of this passes.
function validateProfile(b = {}) {
  const business_name = String(b.business_name || '').trim();
  if (business_name.length < 2 || business_name.length > 60) return { error: 'Shop name must be 2-60 characters.' };

  const m = String(b.phone || '').replace(/[\s-]/g, '').match(/^(?:\+92|0092|92|0)?(3\d{9})$/);
  if (!m) return { error: 'Enter a valid Pakistani mobile number, e.g. 0300 1234567.' };
  const phone = `+92${m[1]}`;

  const cityKey = String(b.city || '').trim().toLowerCase();
  if (!CITY_NAMES[cityKey]) return { error: 'Choose one of the supported cities.' };

  const lat = Number(b.lat), lng = Number(b.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 23.5 || lat > 37.2 || lng < 60.5 || lng > 77.9) {
    return { error: 'Please set your shop location.' };
  }
  const [clat, clng] = CITY_CENTERS[cityKey];
  if (haversineKm(lat, lng, clat, clng) > MAX_KM_FROM_CITY_CENTER) {
    return { error: `Your location is too far from ${CITY_NAMES[cityKey]}. Pick the right city or location.` };
  }

  const specialization = Array.isArray(b.specialization)
    ? [...new Set(b.specialization.map((s) => String(s).toLowerCase()))].filter((s) => SPECS.includes(s)) : [];
  if (specialization.length < 1 || specialization.length > 4) return { error: 'Choose 1 to 4 specializations.' };

  const years_experience = Number.parseInt(b.years_experience, 10);
  if (!(years_experience >= 0 && years_experience <= 60)) return { error: 'Years of experience must be 0-60.' };

  const price_min = Number.parseInt(b.price_min, 10), price_max = Number.parseInt(b.price_max, 10);
  if (!(price_min >= 0 && price_max >= 0 && price_max <= 1000000)) return { error: 'Enter your price range in PKR.' };
  if (price_min > price_max) return { error: 'Minimum price cannot be higher than maximum price.' };

  const address = String(b.address || '').trim().slice(0, 120);
  const opening_hours = String(b.opening_hours || '').trim().slice(0, 60);
  const about = String(b.about || '').trim().slice(0, 300);
  const opening_time = String(b.opening_time || '').trim();
  const closing_time = String(b.closing_time || '').trim();
  const weekly_closed_day = String(b.weekly_closed_day || '').trim();

  const validTime = (time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

  if ((opening_time && !validTime(opening_time)) ||
      (closing_time && !validTime(closing_time))) {
    return { error: 'Enter opening and closing times in HH:MM format.' };
  }

  if (Boolean(opening_time) !== Boolean(closing_time)) {
    return { error: 'Enter both opening and closing times.' };
  }

  const validDays = [
    'Monday', 'Tuesday', 'Wednesday', 'Thursday',
    'Friday', 'Saturday', 'Sunday'
  ];

  if (weekly_closed_day && !validDays.includes(weekly_closed_day)) {
    return { error: 'Choose a valid weekly closing day.' };
  }
  return { value: {business_name,phone,city: CITY_NAMES[cityKey],address,lat,lng,specialization,years_experience,price_min,price_max,opening_hours,opening_time,closing_time,weekly_closed_day,about} };
}

module.exports = function ({ pool, verifyToken }) {
  const r = express.Router();

  // GET /api/tailor/me -> my profile + my listing stats (404 if I have not registered a shop yet)
  r.get('/me', verifyToken, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT tp.*, v.id AS vendor_id, v.is_registered AS listed, v.trust_score, v.trust_badge, v.avg_rating, v.review_count
         FROM tailor_profiles tp LEFT JOIN vendors v ON v.tailor_profile_id = tp.id
         WHERE tp.firebase_uid = $1`, [req.user.uid]);
      if (!rows.length) return res.status(404).json({ error: 'No tailor profile yet' });
      res.json(rows[0]);
    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to load tailor profile' });
    }
  });

  // GET /api/tailor/reviews -> reviews for my own shop
  r.get('/reviews', verifyToken, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT vr.id, vr.rating, vr.comment, vr.on_time,
                vr.alteration_ok, vr.created_at
         FROM vendor_reviews vr
         JOIN vendors v ON v.id = vr.vendor_id
         JOIN tailor_profiles tp ON tp.id = v.tailor_profile_id
         WHERE tp.firebase_uid = $1
         ORDER BY vr.created_at DESC`,
        [req.user.uid]
      );

      res.json({ reviews: result.rows });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to load tailor reviews' });
    }
  });

  // PUT /api/tailor/profile -> create/update my profile AND my vendors row in one transaction
  r.put('/profile', verifyToken, async (req, res) => {
    const uid = req.user.uid;
    const { error, value: p } = validateProfile(req.body);
    if (error) return res.status(400).json({ error });

    const client = await pool.connect();
    try {
      const u = (await client.query('SELECT account_type, full_name FROM users WHERE firebase_uid = $1', [uid])).rows[0];
      if (!u) return res.status(404).json({ error: 'User profile not found' });
      if (u.account_type !== 'tailor') return res.status(403).json({ error: 'Only tailor accounts can register a shop.' });

      await client.query('BEGIN');
      const prof = (await client.query(
        `INSERT INTO tailor_profiles (firebase_uid, business_name, owner_name, phone, city, address, lat, lng,
            specialization, years_experience, price_min, price_max, opening_hours, opening_time, closing_time,
            weekly_closed_day, about)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (firebase_uid) DO UPDATE SET
            business_name=EXCLUDED.business_name, phone=EXCLUDED.phone, city=EXCLUDED.city, address=EXCLUDED.address,
            lat=EXCLUDED.lat, lng=EXCLUDED.lng, specialization=EXCLUDED.specialization,
            years_experience=EXCLUDED.years_experience, price_min=EXCLUDED.price_min, price_max=EXCLUDED.price_max,
            opening_hours=EXCLUDED.opening_hours,
            opening_time=EXCLUDED.opening_time,
            closing_time=EXCLUDED.closing_time,
            weekly_closed_day=EXCLUDED.weekly_closed_day,
            about=EXCLUDED.about,
            updated_at=NOW()
         RETURNING *`,
              [uid, p.business_name, u.full_name, p.phone, p.city, p.address, p.lat, p.lng, p.specialization,
              p.years_experience, p.price_min, p.price_max, p.opening_hours, p.opening_time,
              p.closing_time, p.weekly_closed_day, p.about])).rows[0];

      const listed = prof.status === 'active';                  // suspended tailors stay hidden even if they edit
      const vendor = (await client.query(
        `INSERT INTO vendors (external_key, name, vendor_type, city, address, lat, lng, phone, opening_hours,
          opening_time, closing_time, weekly_closed_day, specialization, years_experience, price_min, price_max,
          about, source, verified, is_registered, tailor_profile_id)
         VALUES ($1,$2,'tailor',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'registered',$17,$17,$18)
         ON CONFLICT (external_key) DO UPDATE SET
            name=EXCLUDED.name, city=EXCLUDED.city, address=EXCLUDED.address, lat=EXCLUDED.lat, lng=EXCLUDED.lng,
            phone=EXCLUDED.phone,
            opening_hours=EXCLUDED.opening_hours,
            opening_time=EXCLUDED.opening_time,
            closing_time=EXCLUDED.closing_time,
            weekly_closed_day=EXCLUDED.weekly_closed_day,
            specialization=EXCLUDED.specialization,
            years_experience=EXCLUDED.years_experience, price_min=EXCLUDED.price_min, price_max=EXCLUDED.price_max,
            about=EXCLUDED.about, verified=EXCLUDED.verified, is_registered=EXCLUDED.is_registered
         RETURNING id`,
        [`tailor:${prof.id}`,prof.business_name,prof.city,prof.address,prof.lat,prof.lng,prof.phone,prof.opening_hours,prof.opening_time,prof.closing_time,prof.weekly_closed_day,prof.specialization,prof.years_experience,prof.price_min,prof.price_max,prof.about,listed,prof.id])).rows[0];

      await client.query('UPDATE users SET city = $1 WHERE firebase_uid = $2', [prof.city, uid]);
      await client.query('COMMIT');
      res.json({ success: true, profile: prof, vendor_id: vendor.id, listed });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(err); res.status(500).json({ error: 'Failed to save tailor profile' });
    } finally {
      client.release();
    }
  });

  // GET /api/tailor/requests -> contact requests and design briefs customers sent to MY shop
  r.get('/requests', verifyToken, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT q.id, q.request_type, q.message, q.design_brief,
                q.measurements_shared, q.created_at, q.status,
                q.tailor_reply, q.responded_at,
                u.full_name AS customer_name
         FROM vendor_requests q
         JOIN vendors v ON v.id = q.vendor_id
         JOIN tailor_profiles tp ON tp.id = v.tailor_profile_id
         LEFT JOIN users u ON u.firebase_uid = q.firebase_uid
         WHERE tp.firebase_uid = $1 ORDER BY q.created_at DESC LIMIT 50`, [req.user.uid]);
      res.json(rows);
    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to load requests' });
    }
  });

  // PATCH /api/tailor/requests/:id
  // Allows a tailor to reply to or update a request sent to their own shop.
  r.patch('/requests/:id', verifyToken, async (req, res) => {
    try {
      const requestId = Number.parseInt(req.params.id, 10);
      const { tailor_reply, status } = req.body;

      if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({ error: 'Invalid request ID.' });
      }

      const allowedStatuses = [
        'pending',
        'accepted',
        'rejected',
        'in_progress',
        'completed'
      ];

      if (status !== undefined && !allowedStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid request status.' });
      }

      if (tailor_reply === undefined && status === undefined) {
        return res.status(400).json({
          error: 'Provide a reply or a status update.'
        });
      }

      if (
        tailor_reply !== undefined &&
        (typeof tailor_reply !== 'string' ||
         tailor_reply.trim().length < 1 ||
         tailor_reply.trim().length > 1000)
      ) {
        return res.status(400).json({
          error: 'Reply must be between 1 and 1000 characters.'
        });
      }

      const result = await pool.query(
        `UPDATE vendor_requests q
         SET
           tailor_reply = CASE
             WHEN $2::boolean THEN $3
             ELSE q.tailor_reply
           END,
           status = COALESCE($4, q.status),
           responded_at = CASE
             WHEN $2::boolean THEN NOW()
             ELSE q.responded_at
           END
         FROM vendors v
         JOIN tailor_profiles tp ON tp.id = v.tailor_profile_id
         WHERE q.vendor_id = v.id
           AND q.id = $1
           AND tp.firebase_uid = $5
         RETURNING q.id, q.status, q.tailor_reply, q.responded_at`,
        [
          requestId,
          tailor_reply !== undefined,
          tailor_reply === undefined ? null : tailor_reply.trim(),
          status === undefined ? null : status,
          req.user.uid
        ]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: 'Request not found for your boutique.'
        });
      }

      res.json({
        success: true,
        request: result.rows[0]
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({
        error: 'Failed to update customer request.'
      });
    }
  });


  return r;
};
module.exports.validateProfile = validateProfile;
