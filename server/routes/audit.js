const express = require('express');
const { query, validationResult } = require('express-validator');
const AuditLog = require('../models/AuditLog');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Get audit logs (Admin only) (SR-005-01 to SR-005-10)
router.get('/', requireRole('admin'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('action').optional().isIn([
    'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGE', 'USER_CREATED',
    'USER_UPDATED', 'ROLE_CHANGED', 'CSV_UPLOAD', 'RECORD_CREATED',
    'RECORD_UPDATED', 'RECORD_DELETED', 'DATA_EXPORT', 'AUTHORIZATION_FAILED'
  ]),
  query('userId').optional().isMongoId(),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid filter parameters' });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const skip = (page - 1) * limit;

    const matchStage = {};
    
    if (req.query.action) matchStage.action = req.query.action;
    if (req.query.userId) matchStage.userId = req.query.userId;
    
    if (req.query.startDate || req.query.endDate) {
      matchStage.timestamp = {};
      if (req.query.startDate) matchStage.timestamp.$gte = new Date(req.query.startDate);
      if (req.query.endDate) matchStage.timestamp.$lte = new Date(req.query.endDate);
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(matchStage)
        .populate('userId', 'username email')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(matchStage)
    ]);

    res.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Audit log fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

module.exports = router;

