require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:3000',
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    // Allow any vercel.app subdomain + explicit allowed origins
    if (origin.endsWith('.vercel.app') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Rate limiters
const limiter    = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
const sosLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });
app.use('/api/', limiter);

// Routes
app.use('/api/auth',          require('./routes/auth'));
app.use('/api/sos',           sosLimiter, require('./routes/sos'));
app.use('/api/trusted-circle',require('./routes/trustedCircle'));
app.use('/api/community',     require('./routes/communityMap'));
app.use('/api/route',         require('./routes/safeRoute'));
app.use('/api/vault',         require('./routes/evidenceVault'));
app.use('/api/missing',       require('./routes/missingPerson'));
app.use('/api/mental',        require('./routes/mentalHealth'));
app.use('/api/cyber',         require('./routes/cyberSafety'));
app.use('/api/businesses',    require('./routes/safeBusinesses'));
app.use('/api/chat',          require('./routes/aiChat'));

// Health check
app.get('/api/health', (_, res) => res.json({
  status: 'ok',
  service: 'HerShield API',
  version: '1.0.0',
  timestamp: new Date().toISOString(),
}));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`\n🛡️  HerShield API running on port ${PORT}`);
  console.log(`📡  Health: http://localhost:${PORT}/api/health\n`);
});
