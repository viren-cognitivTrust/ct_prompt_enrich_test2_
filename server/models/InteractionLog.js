const mongoose = require('mongoose');

const interactionLogSchema = new mongoose.Schema({
  customerId: {
    type: String,
    required: true,
    index: true
  },
  customerName: {
    type: String,
    required: true
  },
  customerEmail: {
    type: String,
    required: true,
    index: true
  },
  interactionType: {
    type: String,
    enum: ['call', 'email', 'chat', 'meeting', 'other'],
    required: true
  },
  interactionDate: {
    type: Date,
    required: true,
    index: true
  },
  duration: {
    type: Number, // in minutes
    min: 0
  },
  outcome: {
    type: String,
    enum: ['resolved', 'escalated', 'pending', 'closed'],
    required: true
  },
  notes: {
    type: String,
    maxlength: 5000
  },
  agentName: {
    type: String,
    required: true
  },
  agentId: {
    type: String,
    required: true
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  uploadId: {
    type: String, // Reference to upload batch
    index: true
  },
  checksum: {
    type: String // For data integrity (SR-002-09)
  }
}, {
  timestamps: true
});

// Indexes for performance
interactionLogSchema.index({ interactionDate: -1 });
interactionLogSchema.index({ customerId: 1, interactionDate: -1 });
interactionLogSchema.index({ outcome: 1, interactionDate: -1 });

module.exports = mongoose.model('InteractionLog', interactionLogSchema);

