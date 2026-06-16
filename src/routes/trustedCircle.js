const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const auth = require('../middleware/auth');

// Get trusted contacts
router.get('/', auth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM trusted_contacts WHERE user_id=$1 ORDER BY created_at',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add trusted contact
router.post('/', auth, async (req, res) => {
  try {
    const { name, phone, relationship } = req.body;
    if (!name || !phone) return res.status(400).json({ error: 'Name and phone required' });

    const count = await db.query('SELECT COUNT(*) FROM trusted_contacts WHERE user_id=$1', [req.user.id]);
    if (parseInt(count.rows[0].count) >= 10) {
      return res.status(400).json({ error: 'Maximum 10 trusted contacts allowed' });
    }

    const id = uuidv4();
    await db.query(
      `INSERT INTO trusted_contacts (id, user_id, name, phone, relationship, created_at)
       VALUES ($1,$2,$3,$4,$5,NOW())`,
      [id, req.user.id, name, phone, relationship || 'Other']
    );
    res.status(201).json({ id, name, phone, relationship });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Remove trusted contact
router.delete('/:id', auth, async (req, res) => {
  try {
    await db.query('DELETE FROM trusted_contacts WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Share live location check-in
router.post('/checkin', auth, async (req, res) => {
  try {
    const { latitude, longitude, message, arrived } = req.body;
    await db.query(
      `INSERT INTO location_checkins (id, user_id, latitude, longitude, message, arrived, checked_at)
       VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,NOW())`,
      [req.user.id, latitude, longitude, message || null, arrived || false]
    );
    res.json({ sent: true, message: arrived ? 'Arrival confirmed sent to trusted circle.' : 'Location shared with trusted circle.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get recent check-ins
router.get('/checkins', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM location_checkins WHERE user_id=$1 ORDER BY checked_at DESC LIMIT 10`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
