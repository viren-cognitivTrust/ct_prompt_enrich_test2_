const express = require('express');
const { query, validationResult } = require('express-validator');
const InteractionLog = require('../models/InteractionLog');
const { requireAuth } = require('../middleware/auth');
const { logAuditEvent } = require('../middleware/auditLogger');
const mongoSanitize = require('express-mongo-sanitize');

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Get analytics dashboard data
router.get('/dashboard', [
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('outcome').optional().isIn(['resolved', 'escalated', 'pending', 'closed']),
  query('interactionType').optional().isIn(['call', 'email', 'chat', 'meeting', 'other']),
  query('customerId').optional().trim().escape()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid filter parameters' });
    }

    // Sanitize query parameters (SR-003-11)
    const filters = mongoSanitize.sanitize(req.query);
    
    const matchStage = {};
    
    if (filters.startDate || filters.endDate) {
      matchStage.interactionDate = {};
      if (filters.startDate) matchStage.interactionDate.$gte = new Date(filters.startDate);
      if (filters.endDate) matchStage.interactionDate.$lte = new Date(filters.endDate);
    }
    
    if (filters.outcome) {
      matchStage.outcome = filters.outcome;
    }
    
    if (filters.interactionType) {
      matchStage.interactionType = filters.interactionType;
    }
    
    if (filters.customerId) {
      matchStage.customerId = filters.customerId;
    }

    // Aggregated metrics
    const metrics = await InteractionLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalInteractions: { $sum: 1 },
          resolvedCount: {
            $sum: { $cond: [{ $eq: ['$outcome', 'resolved'] }, 1, 0] }
          },
          escalatedCount: {
            $sum: { $cond: [{ $eq: ['$outcome', 'escalated'] }, 1, 0] }
          },
          pendingCount: {
            $sum: { $cond: [{ $eq: ['$outcome', 'pending'] }, 1, 0] }
          },
          avgDuration: { $avg: '$duration' },
          totalDuration: { $sum: '$duration' }
        }
      }
    ]);

    // Interactions by type
    const byType = await InteractionLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$interactionType',
          count: { $sum: 1 }
        }
      }
    ]);

    // Interactions by outcome
    const byOutcome = await InteractionLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$outcome',
          count: { $sum: 1 }
        }
      }
    ]);

    // Recent interactions
    const recentInteractions = await InteractionLog.find(matchStage)
      .sort({ interactionDate: -1 })
      .limit(10)
      .select('customerId customerName interactionType interactionDate outcome agentName')
      .lean();

    res.json({
      metrics: metrics[0] || {
        totalInteractions: 0,
        resolvedCount: 0,
        escalatedCount: 0,
        pendingCount: 0,
        avgDuration: 0,
        totalDuration: 0
      },
      byType,
      byOutcome,
      recentInteractions
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

// Get interaction logs with pagination
router.get('/logs', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('outcome').optional().isIn(['resolved', 'escalated', 'pending', 'closed']),
  query('interactionType').optional().isIn(['call', 'email', 'chat', 'meeting', 'other']),
  query('customerId').optional().trim().escape()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid filter parameters' });
    }

    const filters = mongoSanitize.sanitize(req.query);
    const page = parseInt(filters.page) || 1;
    const limit = Math.min(parseInt(filters.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const matchStage = {};
    
    if (filters.startDate || filters.endDate) {
      matchStage.interactionDate = {};
      if (filters.startDate) matchStage.interactionDate.$gte = new Date(filters.startDate);
      if (filters.endDate) matchStage.interactionDate.$lte = new Date(filters.endDate);
    }
    
    if (filters.outcome) matchStage.outcome = filters.outcome;
    if (filters.interactionType) matchStage.interactionType = filters.interactionType;
    if (filters.customerId) matchStage.customerId = filters.customerId;

    const [logs, total] = await Promise.all([
      InteractionLog.find(matchStage)
        .sort({ interactionDate: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      InteractionLog.countDocuments(matchStage)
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
    console.error('Logs fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

// Get single interaction log
router.get('/logs/:id', async (req, res) => {
  try {
    const log = await InteractionLog.findById(req.params.id).lean();
    if (!log) {
      return res.status(404).json({ error: 'Log not found' });
    }
    res.json({ log });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch log' });
  }
});

// Update interaction log (Analyst and Admin only) (SR-003-17, SR-005-03)
router.put('/logs/:id', requireAuth, async (req, res) => {
  try {
    // Check role (SR-001-12)
    if (!['analyst', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const log = await InteractionLog.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ error: 'Log not found' });
    }

    // Store before values for audit (SR-005-03)
    const beforeValues = {
      outcome: log.outcome,
      notes: log.notes,
      duration: log.duration
    };

    // Validate and update
    const { outcome, notes, duration } = req.body;
    
    if (outcome && ['resolved', 'escalated', 'pending', 'closed'].includes(outcome)) {
      log.outcome = outcome;
    }
    
    if (notes !== undefined) {
      log.notes = mongoSanitize.sanitize(String(notes)).substring(0, 5000);
    }
    
    if (duration !== undefined) {
      log.duration = Math.max(0, parseInt(duration) || 0);
    }

    await log.save();

    // Log update (SR-005-03)
    await logAuditEvent(req, 'RECORD_UPDATED', {
      resource: 'interaction_log',
      resourceId: log._id.toString(),
      before: beforeValues,
      after: {
        outcome: log.outcome,
        notes: log.notes,
        duration: log.duration
      }
    }, 'SUCCESS');

    res.json({ log });
  } catch (error) {
    console.error('Update error:', error);
    res.status(500).json({ error: 'Failed to update log' });
  }
});

module.exports = router;

