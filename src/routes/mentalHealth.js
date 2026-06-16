const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

const MOOD_LABELS = { 5: 'Happy', 4: 'Okay', 3: 'Sad', 2: 'Anxious', 1: 'Distressed' };

// Submit mood check-in
router.post('/checkin', auth, async (req, res) => {
  try {
    const { mood_value, notes } = req.body;
    if (!mood_value || mood_value < 1 || mood_value > 5) {
      return res.status(400).json({ error: 'mood_value must be 1–5' });
    }
    const result = await db.query(
      `INSERT INTO mood_checkins (user_id, mood_value, mood_label, notes)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.user.id, mood_value, MOOD_LABELS[mood_value], notes || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get mood history (last 30 days)
router.get('/checkins', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, mood_value, mood_label, notes, checked_at
       FROM mood_checkins WHERE user_id=$1
       AND checked_at > NOW() - INTERVAL '30 days'
       ORDER BY checked_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Today's check-in
router.get('/checkins/today', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM mood_checkins WHERE user_id=$1
       AND checked_at::date = CURRENT_DATE ORDER BY checked_at DESC LIMIT 1`,
      [req.user.id]
    );
    res.json(result.rows[0] || null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save journal entry
router.post('/journal', auth, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Content required' });
    const result = await db.query(
      `INSERT INTO journal_entries (user_id, content) VALUES ($1,$2) RETURNING *`,
      [req.user.id, content]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get journal entries
router.get('/journal', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, content, created_at FROM journal_entries WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete journal entry
router.delete('/journal/:id', auth, async (req, res) => {
  try {
    await db.query('DELETE FROM journal_entries WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mood analytics (weekly summary)
router.get('/analytics', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT
         AVG(mood_value)::numeric(3,1) as avg_mood,
         MIN(mood_value) as lowest,
         MAX(mood_value) as highest,
         COUNT(*) as total_checkins,
         COUNT(CASE WHEN mood_value <= 2 THEN 1 END) as distressed_days
       FROM mood_checkins
       WHERE user_id=$1 AND checked_at > NOW() - INTERVAL '7 days'`,
      [req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
