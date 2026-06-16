const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

const INCIDENT_TYPES = [
  'harassment', 'stalking', 'unsafe_taxi', 'unsafe_area',
  'assault_attempt', 'domestic_violence', 'theft', 'other',
];

// Get incidents in area (public)
router.get('/incidents', async (req, res) => {
  try {
    const { lat, lng, radius = 5 } = req.query; // radius in km
    if (!lat || !lng) return res.status(400).json({ error: 'lat and lng required' });

    const result = await db.query(
      `SELECT id, type, description, latitude, longitude, severity,
              DATE_TRUNC('day', reported_at) as date,
              COUNT(*) OVER (PARTITION BY ROUND(latitude::numeric,2), ROUND(longitude::numeric,2)) as cluster_count
       FROM incident_reports
       WHERE (6371 * acos(
           cos(radians($1)) * cos(radians(latitude)) *
           cos(radians(longitude) - radians($2)) +
           sin(radians($1)) * sin(radians(latitude))
         )) < $3
         AND reported_at > NOW() - INTERVAL '90 days'
       ORDER BY reported_at DESC
       LIMIT 200`,
      [lat, lng, radius]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get hotspot summary
router.get('/hotspots', async (req, res) => {
  try {
    const { lat, lng, radius = 10 } = req.query;
    const result = await db.query(
      `SELECT ROUND(latitude::numeric,2) as lat, ROUND(longitude::numeric,2) as lng,
              COUNT(*) as report_count,
              MAX(reported_at) as last_report,
              array_agg(DISTINCT type) as types
       FROM incident_reports
       WHERE (6371 * acos(
           cos(radians($1)) * cos(radians(latitude)) *
           cos(radians(longitude) - radians($2)) +
           sin(radians($1)) * sin(radians(latitude))
         )) < $3
         AND reported_at > NOW() - INTERVAL '30 days'
       GROUP BY ROUND(latitude::numeric,2), ROUND(longitude::numeric,2)
       HAVING COUNT(*) >= 2
       ORDER BY report_count DESC
       LIMIT 50`,
      [lat, lng, radius]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Submit incident report (requires auth)
router.post('/report', auth, async (req, res) => {
  try {
    const { type, description, latitude, longitude, severity, time_of_incident } = req.body;
    if (!type || !latitude || !longitude) {
      return res.status(400).json({ error: 'Type, latitude and longitude required' });
    }
    if (!INCIDENT_TYPES.includes(type)) {
      return res.status(400).json({ error: 'Invalid incident type' });
    }

    await db.query(
      `INSERT INTO incident_reports (id, user_id, type, description, latitude, longitude, severity, time_of_incident, reported_at)
       VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,NOW())`,
      [req.user.id, type, description || null, latitude, longitude, severity || 'medium', time_of_incident || null]
    );
    res.status(201).json({ message: 'Incident reported. Thank you for keeping the community safe.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get my reports
router.get('/my-reports', auth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM incident_reports WHERE user_id=$1 ORDER BY reported_at DESC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
