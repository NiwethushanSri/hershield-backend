const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Get active alerts (public — anyone can view)
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, age, gender, last_seen, last_location, description, vehicle,
              contact_phone, photo_url, status, created_at
       FROM missing_person_alerts
       WHERE status = 'active'
       ORDER BY created_at DESC
       LIMIT 50`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Report missing person
router.post('/', auth, async (req, res) => {
  try {
    const { name, age, gender, last_seen, last_location, description, vehicle, contact_phone } = req.body;
    if (!name || !contact_phone) return res.status(400).json({ error: 'Name and contact phone required' });

    const result = await db.query(
      `INSERT INTO missing_person_alerts
         (reported_by, name, age, gender, last_seen, last_location, description, vehicle, contact_phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [req.user.id, name, age || null, gender || 'Female', last_seen || null, last_location || null,
       description || null, vehicle || null, contact_phone]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resolve / mark as found
router.patch('/:id/resolve', auth, async (req, res) => {
  try {
    await db.query(
      `UPDATE missing_person_alerts SET status='found', resolved_at=NOW()
       WHERE id=$1 AND reported_by=$2`,
      [req.params.id, req.user.id]
    );
    res.json({ status: 'found' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// My reports
router.get('/mine', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM missing_person_alerts WHERE reported_by=$1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
