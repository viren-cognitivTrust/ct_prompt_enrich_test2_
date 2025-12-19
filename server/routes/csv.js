const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const { promisify } = require('util');
const readFile = promisify(fs.readFile);
const unlink = promisify(fs.unlink);
const mkdir = promisify(fs.mkdir);
const path = require('path');
const crypto = require('crypto');
const { requireAuth, requireMinRole } = require('../middleware/auth');
const { logAuditEvent } = require('../middleware/auditLogger');
const Upload = require('../models/Upload');
const InteractionLog = require('../models/InteractionLog');
const xss = require('xss');

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

// Configure multer for file uploads (SR-003-01, SR-003-02, SR-003-07)
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');
    await mkdir(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Randomize filename to prevent path traversal (SR-003-07)
    const randomName = crypto.randomBytes(16).toString('hex');
    const ext = path.extname(file.originalname);
    cb(null, `${randomName}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit (SR-003-02)
  },
  fileFilter: (req, file, cb) => {
    // Validate MIME type (SR-003-01)
    const allowedMimes = ['text/csv', 'application/vnd.ms-excel', 'text/plain'];
    if (allowedMimes.includes(file.mimetype) || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only CSV files are allowed.'));
    }
  }
});

// Sanitize CSV content to prevent formula injection (SR-003-06)
function sanitizeCSVValue(value) {
  if (!value) return value;
  const str = String(value).trim();
  // Prevent formula injection
  if (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@')) {
    return "'" + str; // Prefix with single quote
  }
  return xss(str); // Also prevent XSS
}

// Process CSV file in background
async function processCSVFile(filePath, uploadId, userId) {
  try {
    const upload = await Upload.findById(uploadId);
    upload.status = 'processing';
    await upload.save();

    const records = [];
    const stream = fs.createReadStream(filePath);
    
    return new Promise((resolve, reject) => {
      stream
        .pipe(csv())
        .on('data', (row) => {
          // Validate CSV structure (SR-003-05)
          const requiredFields = ['customerId', 'customerName', 'customerEmail', 
                                 'interactionType', 'interactionDate', 'outcome', 'agentName', 'agentId'];
          const hasAllFields = requiredFields.every(field => row[field] !== undefined);
          
          if (hasAllFields) {
            // Sanitize all values
            const sanitizedRow = {};
            Object.keys(row).forEach(key => {
              sanitizedRow[key] = sanitizeCSVValue(row[key]);
            });

            records.push({
              customerId: sanitizedRow.customerId,
              customerName: sanitizedRow.customerName,
              customerEmail: sanitizedRow.customerEmail,
              interactionType: sanitizedRow.interactionType,
              interactionDate: new Date(sanitizedRow.interactionDate),
              duration: sanitizedRow.duration ? parseInt(sanitizedRow.duration) : null,
              outcome: sanitizedRow.outcome,
              notes: sanitizedRow.notes || '',
              agentName: sanitizedRow.agentName,
              agentId: sanitizedRow.agentId,
              uploadedBy: userId,
              uploadId: uploadId.toString()
            });
          }
        })
        .on('end', async () => {
          try {
            // Insert records in batches
            if (records.length > 0) {
              await InteractionLog.insertMany(records, { ordered: false });
            }

            upload.status = 'completed';
            upload.recordCount = records.length;
            upload.processedAt = new Date();
            await upload.save();

            // Clean up file
            await unlink(filePath);

            resolve({ success: true, recordCount: records.length });
          } catch (error) {
            upload.status = 'failed';
            upload.errorMessage = error.message;
            await upload.save();
            reject(error);
          }
        })
        .on('error', async (error) => {
          upload.status = 'failed';
          upload.errorMessage = error.message;
          await upload.save();
          reject(error);
        });
    });
  } catch (error) {
    throw error;
  }
}

// Upload CSV file (SR-003-01 to SR-003-08, SR-005-04)
router.post('/upload', requireMinRole('analyst'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Calculate checksum (SR-002-09)
    const fileBuffer = await readFile(req.file.path);
    const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    // Create upload record
    const upload = new Upload({
      filename: req.file.filename,
      originalFilename: req.file.originalname,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      uploadedBy: req.user._id,
      storagePath: req.file.path,
      checksum: checksum,
      status: 'pending'
    });

    await upload.save();

    // Log upload (SR-005-04)
    await logAuditEvent(req, 'CSV_UPLOAD', {
      filename: req.file.originalname,
      fileSize: req.file.size,
      uploadId: upload._id.toString()
    }, 'SUCCESS');

    // Process file in background
    processCSVFile(req.file.path, upload._id, req.user._id)
      .catch(error => {
        console.error('Background processing error:', error);
      });

    res.status(202).json({
      message: 'File uploaded successfully. Processing in background.',
      uploadId: upload._id,
      status: 'pending'
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// Get upload status
router.get('/uploads', requireMinRole('analyst'), async (req, res) => {
  try {
    const uploads = await Upload.find({ uploadedBy: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('uploadedBy', 'username');
    
    res.json({ uploads });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch uploads' });
  }
});

module.exports = router;

