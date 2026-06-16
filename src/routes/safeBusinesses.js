const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

const VALID_CATEGORIES = ['Restaurant','Taxi','Hotel','Hostel','Pharmacy','Salon','Clinic','Shelter','Other'];

// Get all verified businesses
router.get('/', async (req, res) => {
  try {
    const { category, search } = req.query;
    let q = `SELECT id, name, category, address, phone, features, verified, badge, rating, review_count, created_at
             FROM safe_businesses WHERE 1=1`;
    const params = [];

    if (category && category !== 'All') {
      params.push(category);
      q += ` AND category = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      q += ` AND (name ILIKE $${params.length} OR address ILIKE $${params.length})`;
    }
    q += ' ORDER BY verified DESC, rating DESC LIMIT 50';

    const result = await db.query(q, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Nominate a business
router.post('/nominate', auth, async (req, res) => {
  try {
    const { name, category, address, phone } = req.body;
    if (!name || !category) return res.status(400).json({ error: 'Name and category required' });
    if (!VALID_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Invalid category' });

    const result = await db.query(
      `INSERT INTO safe_businesses (name, category, address, phone, nominated_by)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, name, category, address, badge, verified`,
      [name, category, address || null, phone || null, req.user.id]
    );
    res.status(201).json({ ...result.rows[0], message: 'Business nominated for verification. Our team will review within 3 days.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rate a business
router.post('/:id/rate', auth, async (req, res) => {
  try {
    const { rating, comment } = req.body;
    if (!rating || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be 1–5' });

    await db.query(
      `INSERT INTO business_ratings (business_id, user_id, rating, comment)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (business_id, user_id) DO UPDATE SET rating=$3, comment=$4, rated_at=NOW()`,
      [req.params.id, req.user.id, rating, comment || null]
    );

    // Recalculate average
    const avg = await db.query(
      `UPDATE safe_businesses SET
         rating = (SELECT AVG(rating)::numeric(3,2) FROM business_ratings WHERE business_id=$1),
         review_count = (SELECT COUNT(*) FROM business_ratings WHERE business_id=$1)
       WHERE id=$1 RETURNING rating, review_count`,
      [req.params.id]
    );
    res.json({ submitted: true, new_rating: avg.rows[0]?.rating });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
