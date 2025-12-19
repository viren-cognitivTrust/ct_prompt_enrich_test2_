const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { logAuditEvent } = require('../middleware/auditLogger');
const xss = require('xss');

const router = express.Router();

// Get CSRF token
router.get('/csrf-token', (req, res) => {
  if (!req.session.csrfToken) {
    req.session.csrfToken = require('uuid').v4();
  }
  res.cookie('XSRF-TOKEN', req.session.csrfToken, {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict'
  });
  res.json({ csrfToken: req.session.csrfToken });
});

// Login (SR-001-09, SR-005-01)
router.post('/login', [
  body('username').trim().isLength({ min: 3 }).escape(),
  body('password').isLength({ min: 12 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid input' });
    }

    const { username, password } = req.body;
    const sanitizedUsername = xss(username.toLowerCase().trim());

    const user = await User.findOne({ username: sanitizedUsername });
    
    if (!user || user.isLocked()) {
      if (user) {
        await user.incLoginAttempts();
        await logAuditEvent(req, 'LOGIN_FAILED', {
          username: sanitizedUsername,
          reason: 'Account locked or not found'
        }, 'FAILURE');
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    
    if (!isMatch) {
      await user.incLoginAttempts();
      await logAuditEvent(req, 'LOGIN_FAILED', {
        username: sanitizedUsername,
        reason: 'Invalid password'
      }, 'FAILURE');
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Reset failed attempts
    await user.resetLoginAttempts();

    // Regenerate session ID (SR-001-04)
    const oldSessionId = req.sessionID;
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ error: 'Session error' });
      }

      // Set session data
      req.session.userId = user._id.toString();
      req.session.username = user.username;
      req.session.role = user.role;
      req.session.lastActivity = Date.now();
      req.session.csrfToken = require('uuid').v4();

      // Update user last login
      user.lastLogin = new Date();
      user.lastLoginIP = req.ip || req.connection.remoteAddress;
      user.save();

      // Log successful login
      logAuditEvent(req, 'LOGIN', {
        username: user.username,
        role: user.role
      }, 'SUCCESS');

      res.cookie('XSRF-TOKEN', req.session.csrfToken, {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict'
      });

      res.json({
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          mustChangePassword: user.mustChangePassword
        }
      });
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Logout (SR-001-06)
router.post('/logout', requireAuth, async (req, res) => {
  try {
    await logAuditEvent(req, 'LOGOUT', {
      username: req.user.username
    }, 'SUCCESS');

    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: 'Logout failed' });
      }
      res.clearCookie('sessionId');
      res.clearCookie('XSRF-TOKEN');
      res.json({ message: 'Logged out successfully' });
    });
  } catch (error) {
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Get current user
router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
      mustChangePassword: req.user.mustChangePassword
    }
  });
});

// Change password (SR-001-10, SR-001-11)
router.post('/change-password', requireAuth, [
  body('currentPassword').isLength({ min: 12 }),
  body('newPassword').isLength({ min: 12 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Password must be at least 12 characters with uppercase, lowercase, number, and special character' });
    }

    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Check password reuse (SR-001-11)
    const hasUsed = await user.hasUsedPassword(newPassword);
    if (hasUsed) {
      return res.status(400).json({ error: 'Cannot reuse recent passwords' });
    }

    // Update password
    user.password = newPassword;
    user.passwordChangedAt = new Date();
    user.mustChangePassword = false;
    await user.save();

    await logAuditEvent(req, 'PASSWORD_CHANGE', {
      username: user.username
    }, 'SUCCESS');

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Password change error:', error);
    res.status(500).json({ error: 'Password change failed' });
  }
});

module.exports = router;

