const { v4: uuidv4 } = require('uuid');

// CSRF Protection using double-submit cookie pattern (SR-002-11, SR-002-12)
exports.csrfProtection = (req, res, next) => {
  // Skip CSRF for GET, HEAD, OPTIONS
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Generate CSRF token if not exists
  if (!req.session.csrfToken) {
    req.session.csrfToken = uuidv4();
  }

  // Set CSRF token in cookie
  res.cookie('XSRF-TOKEN', req.session.csrfToken, {
    httpOnly: false, // Must be readable by JavaScript
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict'
  });

  // Validate CSRF token for state-changing operations
  const tokenFromHeader = req.headers['x-csrf-token'] || req.headers['x-xsrf-token'];
  const tokenFromSession = req.session.csrfToken;

  if (!tokenFromHeader || tokenFromHeader !== tokenFromSession) {
    return res.status(403).json({ error: 'Invalid CSRF token' });
  }

  next();
};

// Get CSRF token endpoint
exports.getCsrfToken = (req, res) => {
  if (!req.session.csrfToken) {
    req.session.csrfToken = uuidv4();
  }
  
  res.cookie('XSRF-TOKEN', req.session.csrfToken, {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict'
  });
  
  res.json({ csrfToken: req.session.csrfToken });
};

