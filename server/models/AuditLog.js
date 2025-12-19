const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  timestamp: {
    type: Date,
    default: Date.now,
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  username: {
    type: String,
    required: true
  },
  ipAddress: {
    type: String,
    required: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'LOGIN',
      'LOGOUT',
      'LOGIN_FAILED',
      'PASSWORD_CHANGE',
      'USER_CREATED',
      'USER_UPDATED',
      'ROLE_CHANGED',
      'CSV_UPLOAD',
      'RECORD_CREATED',
      'RECORD_UPDATED',
      'RECORD_DELETED',
      'DATA_EXPORT',
      'AUTHORIZATION_FAILED',
      'RATE_LIMIT_EXCEEDED',
      'SESSION_EXPIRED'
    ],
    index: true
  },
  resource: {
    type: String // e.g., 'user', 'interaction_log', 'upload'
  },
  resourceId: {
    type: String
  },
  details: {
    type: mongoose.Schema.Types.Mixed // Before/after values, filter criteria, etc.
  },
  result: {
    type: String,
    enum: ['SUCCESS', 'FAILURE', 'DENIED'],
    required: true
  },
  errorMessage: {
    type: String
  }
}, {
  timestamps: false // We use custom timestamp field
});

// Indexes for efficient querying
auditLogSchema.index({ timestamp: -1, userId: 1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ userId: 1, timestamp: -1 });

// TTL index for automatic deletion after 1 year (SR-005-09)
auditLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 31536000 });

module.exports = mongoose.model('AuditLog', auditLogSchema);

