const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAuditEvent } = require('../middleware/auditLogger');
const xss = require('xss');

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Get all users (Admin only)
router.get('/', requireRole('admin'), async (req, res) => {
  try {
    const users = await User.find({}, { password: 0, passwordHistory: 0 });
    res.json({ users });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Create user (Admin only) (SR-005-06)
router.post('/', requireRole('admin'), [
  body('username').trim().isLength({ min: 3, max: 50 }).escape(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 12 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/),
  body('role').isIn(['viewer', 'analyst', 'admin'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid input' });
    }

    const { username, email, password, role } = req.body;
    const sanitizedUsername = xss(username.toLowerCase().trim());
    const sanitizedEmail = xss(email.toLowerCase().trim());

    // Check if user exists
    const existingUser = await User.findOne({
      $or: [{ username: sanitizedUsername }, { email: sanitizedEmail }]
    });

    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const user = new User({
      username: sanitizedUsername,
      email: sanitizedEmail,
      password: password,
      role: role,
      mustChangePassword: true // SR-001-10
    });

    await user.save();

    await logAuditEvent(req, 'USER_CREATED', {
      username: sanitizedUsername,
      email: sanitizedEmail,
      role: role,
      createdBy: req.user.username
    }, 'SUCCESS');

    res.status(201).json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('User creation error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Update user role (Admin only) (SR-005-06)
router.patch('/:id/role', requireRole('admin'), [
  body('role').isIn(['viewer', 'analyst', 'admin'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const { id } = req.params;
    const { role } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const oldRole = user.role;
    user.role = role;
    await user.save();

    await logAuditEvent(req, 'ROLE_CHANGED', {
      username: user.username,
      oldRole: oldRole,
      newRole: role,
      changedBy: req.user.username
    }, 'SUCCESS');

    res.json({
      user: {
        id: user._id,
        username: user.username,
        role: user.role
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

// Delete user (Admin only)
router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Don't allow self-deletion
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    await User.deleteOne({ _id: req.params.id });

    await logAuditEvent(req, 'USER_DELETED', {
      deletedUsername: user.username,
      deletedBy: req.user.username
    }, 'SUCCESS');

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

module.exports = router;

