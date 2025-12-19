const express = require('express');
const { query, validationResult } = require('express-validator');
const { stringify } = require('csv-stringify');
const InteractionLog = require('../models/InteractionLog');
const { requireAuth, requireMinRole } = require('../middleware/auth');
const { logAuditEvent } = require('../middleware/auditLogger');
const mongoSanitize = require('express-mongo-sanitize');

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Sanitize CSV value to prevent injection (SR-004-14)
function sanitizeCSVExport(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  // Prevent formula injection
  if (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@')) {
    return "'" + str;
  }
  return str.replace(/"/g, '""'); // Escape quotes
}

// Export data to CSV (SR-004-12 to SR-004-16)
router.get('/csv', requireMinRole('analyst'), [
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('outcome').optional().isIn(['resolved', 'escalated', 'pending', 'closed']),
  query('interactionType').optional().isIn(['call', 'email', 'chat', 'meeting', 'other']),
  query('customerId').optional().trim().escape(),
  query('limit').optional().isInt({ min: 1, max: 100000 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid filter parameters' });
    }

    const filters = mongoSanitize.sanitize(req.query);
    const limit = Math.min(parseInt(filters.limit) || 10000, 100000); // Max 100k records (SR-004-13)

    const matchStage = {};
    
    if (filters.startDate || filters.endDate) {
      matchStage.interactionDate = {};
      if (filters.startDate) matchStage.interactionDate.$gte = new Date(filters.startDate);
      if (filters.endDate) matchStage.interactionDate.$lte = new Date(filters.endDate);
    }
    
    if (filters.outcome) matchStage.outcome = filters.outcome;
    if (filters.interactionType) matchStage.interactionType = filters.interactionType;
    if (filters.customerId) matchStage.customerId = filters.customerId;

    // Check record count
    const count = await InteractionLog.countDocuments(matchStage);
    
    if (count > limit) {
      // Require admin approval for large exports (SR-004-16)
      if (req.user.role !== 'admin') {
        return res.status(403).json({ 
          error: `Export exceeds limit. Found ${count} records. Admin approval required for exports over ${limit} records.` 
        });
      }
    }

    const logs = await InteractionLog.find(matchStage)
      .limit(limit)
      .sort({ interactionDate: -1 })
      .lean();

    // Generate CSV
    const csvData = [];
    csvData.push([
      'Customer ID',
      'Customer Name',
      'Customer Email',
      'Interaction Type',
      'Interaction Date',
      'Duration (minutes)',
      'Outcome',
      'Notes',
      'Agent Name',
      'Agent ID'
    ]);

    logs.forEach(log => {
      csvData.push([
        sanitizeCSVExport(log.customerId),
        sanitizeCSVExport(log.customerName),
        sanitizeCSVExport(log.customerEmail),
        sanitizeCSVExport(log.interactionType),
        sanitizeCSVExport(log.interactionDate),
        sanitizeCSVExport(log.duration),
        sanitizeCSVExport(log.outcome),
        sanitizeCSVExport(log.notes),
        sanitizeCSVExport(log.agentName),
        sanitizeCSVExport(log.agentId)
      ]);
    });

    stringify(csvData, (err, output) => {
      if (err) {
        return res.status(500).json({ error: 'CSV generation failed' });
      }

      // Log export (SR-005-05)
      logAuditEvent(req, 'DATA_EXPORT', {
        recordCount: logs.length,
        filters: filters
      }, 'SUCCESS');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="export-${Date.now()}.csv"`);
      res.send(output);
    });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Export failed' });
  }
});

module.exports = router;

