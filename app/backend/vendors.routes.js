// Module 8 - Tailor Discovery REST API. Mounted in index.js:
//   app.use('/api/vendors', require('./vendors.routes')({ pool, verifyToken }));
const express = require('express');
const supabase = require('./supabase');

const ML_URL = process.env.ML_URL || 'http://localhost:8000';
const CITY_CENTERS = {
  islamabad: [33.6844, 73.0479], rawalpindi: [33.5973, 73.0479], lahore: [31.5204, 74.3587],
  karachi: [24.8607, 67.0011], faisalabad: [31.4504, 73.1350],
};
const W = { prox: 0.30, trust: 0.25, spec: 0.20, price: 0.15, rating: 0.10 };   // smart-matching weights (FE-8.2)
// Only show tailors who registered through FitCheck and have active profiles.
const REGISTERED_TAILOR_FILTER = `
  v.is_registered = TRUE
  AND v.vendor_type = 'tailor'
  AND v.source = 'registered'
  AND v.tailor_profile_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM tailor_profiles tp
    WHERE tp.id = v.tailor_profile_id
      AND tp.status = 'active'
  )
`;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371, p = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * p) / 2) ** 2 +
            Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(((lng2 - lng1) * p) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function specMatch(spec, garment) {
  if (!garment) return 0.5;
  const g = garment.toLowerCase();
  return (spec || []).some((s) => s.includes(g) || g.includes(s)) ? 1 : 0.2;
}

function priceFit(v, budget) {
  if (!budget || !v.price_min) return 0.5;
  if (budget >= v.price_max) return 1;
  if (budget < v.price_min) return 0;
  return (budget - v.price_min) / (v.price_max - v.price_min);
}

// match score 0..1 combining proximity, trust, garment specialization, price fit and rating
function matchScore(v, { km, garment, budget }) {
  const prox = km == null ? 0.5 : 1 / (1 + km / 3);
  return W.prox * prox + W.trust * ((v.trust_score || 60) / 100) + W.spec * specMatch(v.specialization, garment) +
         W.price * priceFit(v, budget) + W.rating * ((v.avg_rating || 3) / 5);
}

// Python FastAPI does the "AI" part. If it is down, vendors still work (SRS REL-5) -> local fallback.
async function callML(path, body) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${ML_URL}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal,
    });
    clearTimeout(t);
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
function localTrust({ rating, on_time_rate, alteration_accuracy, sentiment, review_count: n }) {
  const starRating = clamp((rating || 0) / 5);

  const comp =
    0.35 * starRating +
    0.30 * on_time_rate +
    0.25 * alteration_accuracy +
    0.10 * sentiment;

  const t = Math.round(100 * ((n * comp + 3 * 0.6) / (n + 3)));

  const badge = n === 0 ? 'New'
    : t >= 80 && n >= 8 ? 'Elite Tailor'
    : t >= 72 ? 'Top Rated'
    : t >= 60 && n < 8 ? 'Rising Star'
    : 'Verified';

  return { trust_score: t, badge };
}

async function addShopPhotoUrl(v) {
  if (!v.shop_photo_path) {
    return { ...v, shop_photo_url: null };
  }

  const { data, error } = await supabase.storage
    .from('fitcheck-tailor-porfolio-images')
    .createSignedUrl(v.shop_photo_path, 3600);

  if (error) {
    console.error('Failed to create vendor shop photo URL:', error.message);
    return { ...v, shop_photo_url: null };
  }

  return { ...v, shop_photo_url: data.signedUrl };
}

function publicVendor(v, extra = {}) {
  const { phone, opening_hours, created_at, ...rest } = v;     // phone only goes out on the detail route
  return { ...rest, opening_hours, ...extra };
}

// FR11.6: short rule-based "how well does this vendor suit you" text
function insight(v, garment) {
  const spec = (v.specialization || []).join(', ') || 'general tailoring';
  const fit = garment ? (specMatch(v.specialization, garment) === 1
    ? `Strong match for ${garment}.` : `Not a ${garment} specialist; better for ${spec}.`) : '';
  return `${v.name} specializes in ${spec} with ${v.years_experience ?? '?'} years of experience. ` +
         `Typical price PKR ${v.price_min}-${v.price_max}. ${fit}`.trim();
}

module.exports = function ({ pool, verifyToken }) {
  const r = express.Router();
  r.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(404).json({ error: 'Not found' })));

  // GET /api/vendors?city=&lat=&lng=&garment=&budget=&type=&q=&sort=match|distance|rating|trust|price&limit=
  r.get('/', async (req, res) => {
    try {
      const { city, garment, type, q } = req.query;
      const budget = parseInt(req.query.budget, 10) || null;
      const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
      const sort = req.query.sort || 'match';
      let lat = parseFloat(req.query.lat), lng = parseFloat(req.query.lng);
      if ((isNaN(lat) || isNaN(lng)) && city && CITY_CENTERS[city.toLowerCase()]) [lat, lng] = CITY_CENTERS[city.toLowerCase()];
      const hasPos = !isNaN(lat) && !isNaN(lng);

      const { rows } = await pool.query(
        `SELECT v.* FROM vendors v
        WHERE ${REGISTERED_TAILOR_FILTER}
          AND ($1::text IS NULL OR LOWER(v.city) = LOWER($1))
          AND ($2::text IS NULL OR v.vendor_type = $2)
          AND ($3::text IS NULL OR v.name ILIKE '%' || $3 || '%')`,
        [city || null, type || null, q || null]
      );

      let list = await Promise.all(rows.map(async (v) => {
        const km = hasPos ? haversineKm(lat, lng, v.lat, v.lng) : null;
        const vendor = publicVendor(v, {
          distance_km: km == null ? null : Math.round(km * 10) / 10,
          match_score: Math.round(100 * matchScore(v, { km, garment, budget })),
        });

        return addShopPhotoUrl(vendor);
      }));
      const by = {
        match: (a, b) => b.match_score - a.match_score,
        distance: (a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9),
        rating: (a, b) => b.avg_rating - a.avg_rating,
        trust: (a, b) => (b.trust_score || 0) - (a.trust_score || 0),
        price: (a, b) => a.price_min - b.price_min,
      };
      list.sort(by[sort] || by.match);
      res.json({ count: list.length, vendors: list.slice(0, limit) });
    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to load vendors' });
    }
  });

  // GET /api/vendors/heatmap?city=  -> [{lat,lng,weight}] (FE-8.4)  (must stay ABOVE /:id)
  r.get('/heatmap', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT v.lat, v.lng, v.trust_score
        FROM vendors v
        WHERE ${REGISTERED_TAILOR_FILTER}
          AND ($1::text IS NULL OR LOWER(v.city) = LOWER($1))`,
        [req.query.city || null]);
      res.json(rows.map((v) => ({ lat: v.lat, lng: v.lng, weight: (v.trust_score || 50) / 100 })));
    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to load heatmap' });
    }
  });

  // GET /api/vendors/:id?garment=  -> profile + latest reviews (+ phone only if admin-verified, FR11.5)
  r.get('/:id', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT v.*, tp.owner_name
          FROM vendors v
          LEFT JOIN tailor_profiles tp ON tp.id = v.tailor_profile_id
          WHERE v.id = $1 AND ${REGISTERED_TAILOR_FILTER}`,
        [req.params.id]
      );
      if (!rows.length) return res.status(404).json({ error: 'Vendor not found' });
      const v = rows[0];
      const reviews = await pool.query(
        `SELECT id, rating, comment, on_time, alteration_ok, source, created_at
         FROM vendor_reviews WHERE vendor_id = $1 ORDER BY created_at DESC LIMIT 10`, [v.id]);
            // Only approved portfolio photos are visible to customers.
      const portfolioResult = await pool.query(
        `SELECT id, storage_path
         FROM portfolio_photos
         WHERE tailor_profile_id = $1
           AND approval_status = 'approved'
         ORDER BY created_at DESC`,
        [v.tailor_profile_id]
      );

      const workImages = await Promise.all(
        portfolioResult.rows.map(async (photo) => {
          const { data, error } = await supabase.storage
            .from('fitcheck-tailor-porfolio-images')
            .createSignedUrl(photo.storage_path, 3600);

          if (error) {
            console.error('Failed to sign approved portfolio photo:', error.message);
            return null;
          }

          return {
            id: photo.id,
            url: data.signedUrl,
          };
        })
      );
      const vendor = publicVendor(v, {
        phone: v.verified ? v.phone || null : null,
        insight: insight(v, req.query.garment),
        reviews: reviews.rows,
        work_images: workImages.filter(Boolean),
      });

      res.json(await addShopPhotoUrl(vendor));

    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to load vendor' });
    }
  });

  // POST /api/vendors/:id/reviews {rating, comment, on_time, alteration_ok}   (logged-in users only)
  r.post('/:id/reviews', verifyToken, async (req, res) => {
    const { rating, comment = '', on_time = true, alteration_ok = true } = req.body;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be 1-5' });
    if (String(comment).length > 500) return res.status(400).json({ error: 'Comment is too long (max 500 characters)' });
    try {
      const eligible = await pool.query(
        `SELECT v.id FROM vendors v
        WHERE v.id = $1 AND ${REGISTERED_TAILOR_FILTER}`,
        [req.params.id]
      );

      if (!eligible.rows.length) {
        return res.status(404).json({ error: 'Vendor not found' });
      }
      const sentiment = (await callML('/tailors/sentiment', { text: comment }))?.sentiment ?? 0.5;
      await pool.query(
        `INSERT INTO vendor_reviews (vendor_id, firebase_uid, rating, comment, sentiment, on_time, alteration_ok, source)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'user')
         ON CONFLICT (vendor_id, firebase_uid) DO UPDATE
           SET rating=$3, comment=$4, sentiment=$5, on_time=$6, alteration_ok=$7, created_at=NOW()`,
        [req.params.id, req.user.uid, rating, comment, sentiment, !!on_time, !!alteration_ok]);

      const agg = (await pool.query(
        `SELECT AVG(rating) AS rating, COUNT(*)::int AS n, AVG(on_time::int) AS ot,
                AVG(alteration_ok::int) AS alt, AVG(sentiment) AS sent
         FROM vendor_reviews WHERE vendor_id = $1`, [req.params.id])).rows[0];
      const input = {
        rating: +agg.rating,
        on_time_rate: +agg.ot,
        alteration_accuracy: +agg.alt,
        sentiment: +agg.sent,
        review_count: agg.n,
      };
      const t = (await callML('/tailors/trust-score', input)) || localTrust(input);
      const upd = await pool.query(
        `UPDATE vendors SET avg_rating=$1, review_count=$2, on_time_rate=$3, alteration_accuracy=$4,
                sentiment_score=$5, trust_score=$6, trust_badge=$7 WHERE id=$8
         RETURNING id, avg_rating, review_count, trust_score, trust_badge`,
        [Math.round(+agg.rating * 10) / 10, agg.n, input.on_time_rate, input.alteration_accuracy,
         input.sentiment, t.trust_score, t.badge, req.params.id]);
      res.json({ success: true, vendor: upd.rows[0] });
    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to save review' });
    }
  });

  // POST /api/vendors/:id/contact {request_type:'contact'|'design', message, design_brief, share_measurements}
  r.post('/:id/contact', verifyToken, async (req, res) => {
    const { request_type = 'contact', message = '', design_brief = null, share_measurements = false } = req.body;
    if (!['contact', 'design'].includes(request_type)) return res.status(400).json({ error: 'Invalid request_type' });
    if (request_type === 'design' && !design_brief) return res.status(400).json({ error: 'A saved sketch/design brief is required' });
    try {
      const v = (await pool.query(
        `SELECT v.id, v.phone, v.verified
        FROM vendors v
        WHERE v.id = $1 AND ${REGISTERED_TAILOR_FILTER}`,
        [req.params.id]
      )).rows[0];
      if (!v) return res.status(404).json({ error: 'Vendor not found' });

      let measurements = null;                                   // Module 2 integration, only if the user agreed
      if (share_measurements) {
        measurements = (await pool.query(
          `SELECT b.height_cm, b.shoulder_width_cm, b.hip_width_cm, b.bust_circumference_cm, b.waist_circumference_cm
           FROM body_measurements b JOIN users u ON u.id = b.user_id
           WHERE u.firebase_uid = $1 ORDER BY b.created_at DESC LIMIT 1`, [req.user.uid])).rows[0] || null;
      }
      const saved = await pool.query(
        `INSERT INTO vendor_requests (vendor_id, firebase_uid, request_type, message, design_brief, measurements_shared)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, created_at`,
        [v.id, req.user.uid, request_type, message, design_brief, measurements]);
      res.json({ success: true, request: saved.rows[0], shared_measurements: !!measurements, phone: v.verified ? v.phone || null : null });
    } catch (err) {
      console.error(err); res.status(500).json({ error: 'Failed to send request' });
    }
  });

  return r;
};
module.exports.matchScore = matchScore;
module.exports.haversineKm = haversineKm;
