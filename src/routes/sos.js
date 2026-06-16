const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const auth = require('../middleware/auth');

// Trigger SOS alert
router.post('/trigger', auth, async (req, res) => {
  try {
    const { latitude, longitude, address } = req.body;
    const id = uuidv4();

    await db.query(
      `INSERT INTO sos_alerts (id, user_id, latitude, longitude, address, status, triggered_at)
       VALUES ($1,$2,$3,$4,$5,'active',NOW())`,
      [id, req.user.id, latitude, longitude, address || null]
    );

    // Notify trusted contacts (in production: send SMS/push notifications)
    const contacts = await db.query(
      'SELECT * FROM trusted_contacts WHERE user_id = $1',
      [req.user.id]
    );

    await db.query(
      `INSERT INTO sos_notifications (id, sos_alert_id, contact_id, sent_at)
       SELECT gen_random_uuid(), $1, id, NOW() FROM trusted_contacts WHERE user_id = $2`,
      [id, req.user.id]
    );

    res.status(201).json({
      alert_id: id,
      status: 'active',
      contacts_notified: contacts.rows.length,
      message: 'SOS triggered. Help is on the way.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update location during active SOS
router.patch('/:alertId/location', auth, async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    await db.query(
      `UPDATE sos_alerts SET latitude=$1, longitude=$2, last_location_update=NOW()
       WHERE id=$3 AND user_id=$4`,
      [latitude, longitude, req.params.alertId, req.user.id]
    );
    res.json({ updated: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resolve SOS
router.patch('/:alertId/resolve', auth, async (req, res) => {
  try {
    await db.query(
      `UPDATE sos_alerts SET status='resolved', resolved_at=NOW() WHERE id=$1 AND user_id=$2`,
      [req.params.alertId, req.user.id]
    );
    res.json({ status: 'resolved' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get SOS history
router.get('/history', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM sos_alerts WHERE user_id=$1 ORDER BY triggered_at DESC LIMIT 20`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
