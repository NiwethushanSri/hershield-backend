const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, phone, email, password, emergency_pin } = req.body;
    if (!name || !phone || !password) {
      return res.status(400).json({ error: 'Name, phone and password are required' });
    }

    const existing = await db.query('SELECT id FROM users WHERE phone = $1 OR email = $2', [phone, email]);
    if (existing.rows.length) return res.status(409).json({ error: 'Phone or email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const pinHash = emergency_pin ? await bcrypt.hash(emergency_pin, 10) : null;
    const id = uuidv4();

    await db.query(
      `INSERT INTO users (id, name, phone, email, password_hash, emergency_pin_hash, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())`,
      [id, name, phone, email || null, hash, pinHash]
    );

    const token = jwt.sign({ id, name, phone }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
    res.status(201).json({ token, user: { id, name, phone, email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    const result = await db.query('SELECT * FROM users WHERE phone = $1', [phone]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign(
      { id: user.id, name: user.name, phone: user.phone },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );
    res.json({ token, user: { id: user.id, name: user.name, phone: user.phone, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get profile
router.get('/me', require('../middleware/auth'), async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name, phone, email, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
