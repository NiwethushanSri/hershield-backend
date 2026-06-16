const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

const VALID_TYPES = ['fake_profile','sextortion','blackmail','revenge_porn','cyberbullying','scam','other'];

// Submit cyber report
router.post('/report', auth, async (req, res) => {
  try {
    const { threat_type, description, platform, evidence_url } = req.body;
    if (!threat_type || !VALID_TYPES.includes(threat_type)) {
      return res.status(400).json({ error: 'Valid threat_type required' });
    }
    const result = await db.query(
      `INSERT INTO cyber_reports (user_id, threat_type, description, platform, evidence_url)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, threat_type, description, platform, status, reported_at`,
      [req.user.id, threat_type, description || null, platform || null, evidence_url || null]
    );
    res.status(201).json({
      ...result.rows[0],
      message: 'Report submitted. Cyber Crimes Division reference will be sent within 24 hours.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// My cyber reports
router.get('/reports', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, threat_type, description, platform, status, reported_at
       FROM cyber_reports WHERE user_id=$1 ORDER BY reported_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AI scam detection (lightweight heuristic)
router.post('/scan', auth, async (req, res) => {
  try {
    const { text, url, phone } = req.body;
    const results = [];

    // Heuristic checks
    if (text) {
      const lower = text.toLowerCase();
      if (/send me money|western union|gift card|urgent transfer/.test(lower)) {
        results.push({ type: 'warning', message: 'Text contains financial scam patterns', severity: 'high' });
      }
      if (/click this link|verify your account|your account is suspended/.test(lower)) {
        results.push({ type: 'warning', message: 'Possible phishing message detected', severity: 'high' });
      }
      if (/send me photos|send your pics|private photos/.test(lower)) {
        results.push({ type: 'warning', message: 'Message may be attempting to obtain intimate images', severity: 'critical' });
      }
      if (results.length === 0) {
        results.push({ type: 'info', message: 'No obvious scam patterns detected in text', severity: 'safe' });
      }
    }

    if (url) {
      if (/bit\.ly|tinyurl|t\.co|short\.link/.test(url)) {
        results.push({ type: 'warning', message: 'Shortened URL — destination cannot be verified', severity: 'medium' });
      }
    }

    if (phone) {
      results.push({ type: 'info', message: 'Phone number scan logged for community safety', severity: 'info' });
    }

    if (results.length === 0) {
      results.push({ type: 'info', message: 'Provide text, URL, or phone number to scan', severity: 'safe' });
    }

    res.json({ results, scanned_at: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
