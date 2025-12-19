require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function initAdmin() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/csv-analytics';
    const mongoOptions = {};
    
    if (process.env.MONGODB_USER && process.env.MONGODB_PASSWORD) {
      mongoOptions.authSource = 'admin';
      mongoOptions.auth = {
        username: process.env.MONGODB_USER,
        password: process.env.MONGODB_PASSWORD
      };
    }
    
    await mongoose.connect(mongoUri, mongoOptions);

    console.log('Connected to MongoDB');

    // Check if admin user exists
    const adminExists = await User.findOne({ username: 'admin' });
    
    if (adminExists) {
      console.log('Admin user already exists');
      process.exit(0);
    }

    // Create admin user
    const admin = new User({
      username: 'admin',
      email: 'admin@example.com',
      password: process.env.ADMIN_PASSWORD || 'Admin@12345678', // Change this in production!
      role: 'admin',
      mustChangePassword: true
    });

    await admin.save();
    console.log('Admin user created successfully!');
    console.log('Username: admin');
    console.log('Password: ' + (process.env.ADMIN_PASSWORD || 'Admin@12345678'));
    console.log('⚠️  IMPORTANT: Change the default password on first login!');
    
    process.exit(0);
  } catch (error) {
    console.error('Error initializing admin:', error);
    process.exit(1);
  }
}

initAdmin();

