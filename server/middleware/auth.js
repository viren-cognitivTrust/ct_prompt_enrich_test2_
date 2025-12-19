const User = require('../models/User');

// Authentication middleware (SR-001-04, SR-004-01, SR-004-04)
exports.requireAuth = async (req, res, next) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Check session timeout (30 minutes inactivity) (SR-001-03)
    const now = Date.now();
    const lastActivity = req.session.lastActivity || req.session.cookie.originalMaxAge;
    const inactivityTimeout = 30 * 60 * 1000; // 30 minutes
    
    if (req.session.lastActivity && (now - req.session.lastActivity) > inactivityTimeout) {
      req.session.destroy();
      return res.status(401).json({ error: 'Session expired' });
    }

    // Update last activity
    req.session.lastActivity = now;
    req.session.touch();

    // Verify user still exists and is active
    const user = await User.findById(req.session.userId);
    if (!user || !user.isActive) {
      req.session.destroy();
      return res.status(401).json({ error: 'User account not found or inactive' });
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    return res.status(500).json({ error: 'Authentication error' });
  }
};

// Role-based authorization middleware (SR-001-12, SR-001-13, SR-001-14)
exports.requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      // Log authorization failure (SR-001-15)
      const auditLogger = require('./auditLogger');
      auditLogger(req, 'AUTHORIZATION_FAILED', {
        attemptedAction: req.method + ' ' + req.path,
        requiredRoles: roles,
        userRole: req.user.role
      });
      
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

// Role hierarchy check (SR-001-16)
const roleHierarchy = {
  viewer: 1,
  analyst: 2,
  admin: 3
};

exports.requireMinRole = (minRole) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const userLevel = roleHierarchy[req.user.role] || 0;
    const requiredLevel = roleHierarchy[minRole] || 0;

    if (userLevel < requiredLevel) {
      const auditLogger = require('./auditLogger');
      auditLogger(req, 'AUTHORIZATION_FAILED', {
        attemptedAction: req.method + ' ' + req.path,
        requiredRole: minRole,
        userRole: req.user.role
      });
      
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

