const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const passwordHistorySchema = new mongoose.Schema({
  hash: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    minlength: 3,
    maxlength: 50
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
  },
  password: {
    type: String,
    required: true,
    minlength: 12 // SR-001-07
  },
  passwordHistory: [passwordHistorySchema], // SR-001-11
  role: {
    type: String,
    enum: ['viewer', 'analyst', 'admin'],
    default: 'viewer',
    required: true
  },
  failedLoginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: {
    type: Date
  },
  passwordChangedAt: {
    type: Date,
    default: Date.now
  },
  mustChangePassword: {
    type: Boolean,
    default: false // SR-001-10
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  },
  lastLoginIP: {
    type: String
  }
}, {
  timestamps: true
});

// Password hashing middleware (SR-001-08)
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12); // Work factor 12
    this.password = await bcrypt.hash(this.password, salt);
    
    // Store password in history (SR-001-11)
    if (this.passwordHistory.length >= 5) {
      this.passwordHistory.shift();
    }
    this.passwordHistory.push({ hash: this.password });
    
    next();
  } catch (error) {
    next(error);
  }
});

// Account lockout check (SR-001-09)
userSchema.methods.isLocked = function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
};

// Increment failed login attempts (SR-001-09)
userSchema.methods.incLoginAttempts = async function() {
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $set: { failedLoginAttempts: 1 },
      $unset: { lockUntil: 1 }
    });
  }
  
  const updates = { $inc: { failedLoginAttempts: 1 } };
  if (this.failedLoginAttempts + 1 >= 5 && !this.isLocked()) {
    updates.$set = { lockUntil: Date.now() + 15 * 60 * 1000 }; // 15 minutes
  }
  return this.updateOne(updates);
};

// Reset failed login attempts
userSchema.methods.resetLoginAttempts = async function() {
  return this.updateOne({
    $set: { failedLoginAttempts: 0 },
    $unset: { lockUntil: 1 }
  });
};

// Compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Check password reuse (SR-001-11)
userSchema.methods.hasUsedPassword = async function(candidatePassword) {
  for (const history of this.passwordHistory) {
    if (await bcrypt.compare(candidatePassword, history.hash)) {
      return true;
    }
  }
  return false;
};

module.exports = mongoose.model('User', userSchema);

