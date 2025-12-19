require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const path = require('path');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const csvRoutes = require('./routes/csv');
const analyticsRoutes = require('./routes/analytics');
const exportRoutes = require('./routes/export');
const auditRoutes = require('./routes/audit');
const { errorHandler } = require('./middleware/errorHandler');
const { csrfProtection } = require('./middleware/csrf');
const { auditLogger } = require('./middleware/auditLogger');

const app = express();
const PORT = process.env.PORT || 5000;

// MongoDB Connection
const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/csv-analytics';
const mongoOptions = {};

// Add authentication if credentials are provided
if (process.env.MONGODB_USER && process.env.MONGODB_PASSWORD) {
  mongoOptions.authSource = 'admin';
  mongoOptions.auth = {
    username: process.env.MONGODB_USER,
    password: process.env.MONGODB_PASSWORD
  };
}

mongoose.connect(mongoUri, mongoOptions).then(() => {
  console.log('MongoDB connected');
}).catch(err => {
  console.error('MongoDB connection error:', err);
  process.exit(1);
});

// Security Headers (SR-002-13, SR-002-14, SR-004-07)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  xFrameOptions: { action: 'deny' },
  xContentTypeOptions: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

// CORS Configuration (SR-004-09)
const corsOptions = {
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// Body Parsing Middleware
app.use(express.json({ limit: '1mb' })); // SR-003-13
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// MongoDB Injection Prevention (SR-003-11)
app.use(mongoSanitize());

// Request Logging (SR-004-10)
app.use(morgan('combined', {
  skip: (req, res) => res.statusCode < 400
}));

// Session Configuration (SR-001-01 to SR-001-06)
app.use(session({
  name: 'sessionId',
  secret: process.env.SESSION_SECRET || require('crypto').randomBytes(64).toString('hex'),
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: mongoUri,
    mongoOptions: mongoOptions,
    ttl: 30 * 60, // 30 minutes (SR-001-03)
    touchAfter: 24 * 3600,
    autoRemove: 'native'
  }),
  cookie: {
    httpOnly: true, // SR-001-01
    secure: process.env.NODE_ENV === 'production', // SR-001-01
    sameSite: 'strict', // SR-001-01
    maxAge: 8 * 60 * 60 * 1000 // 8 hours absolute (SR-001-03)
  },
  genid: () => {
    return require('crypto').randomBytes(32).toString('hex'); // 256 bits entropy (SR-001-02)
  }
}));

// API Rate Limiting (SR-004-02)
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    auditLogger(req, 'RATE_LIMIT_EXCEEDED', { ip: req.ip });
    res.status(429).json({ error: 'Too many requests' });
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 login attempts (SR-001-09)
  message: 'Too many login attempts, please try again later.',
  skipSuccessfulRequests: true
});

// Apply rate limiting
app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);

// CSRF Protection (SR-002-11, SR-002-12)
app.use('/api/', csrfProtection);

// Audit Logging Middleware (SR-005-01 to SR-005-10)
app.use('/api/', auditLogger);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/csv', csvRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/audit', auditRoutes);

// Serve static files in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/build')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/build', 'index.html'));
  });
}

// Error Handling Middleware (SR-005-16 to SR-005-20)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

