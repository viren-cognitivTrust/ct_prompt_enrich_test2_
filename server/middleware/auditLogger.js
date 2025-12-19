const AuditLog = require('../models/AuditLog');

// Audit logging middleware (SR-005-01 to SR-005-10)
exports.auditLogger = async (req, res, next) => {
  // Store original json method
  const originalJson = res.json.bind(res);

  // Override json method to log after response
  res.json = function(data) {
    // Log after response is sent
    setImmediate(async () => {
      try {
        const userId = req.session?.userId || null;
        const username = req.user?.username || req.session?.username || 'anonymous';
        const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';

        // Determine action type from route
        let action = 'UNKNOWN';
        if (req.path.includes('/auth/login')) action = data.error ? 'LOGIN_FAILED' : 'LOGIN';
        else if (req.path.includes('/auth/logout')) action = 'LOGOUT';
        else if (req.path.includes('/csv/upload')) action = 'CSV_UPLOAD';
        else if (req.path.includes('/export')) action = 'DATA_EXPORT';
        else if (req.method === 'POST' && req.path.includes('/analytics')) action = 'RECORD_CREATED';
        else if (req.method === 'PUT' || req.method === 'PATCH') action = 'RECORD_UPDATED';
        else if (req.method === 'DELETE') action = 'RECORD_DELETED';

        const result = res.statusCode >= 200 && res.statusCode < 300 ? 'SUCCESS' : 
                      res.statusCode === 403 ? 'DENIED' : 'FAILURE';

        await AuditLog.create({
          timestamp: new Date(),
          userId: userId,
          username: username,
          ipAddress: ipAddress,
          action: action,
          resource: req.path.split('/')[2] || null,
          resourceId: req.params.id || null,
          details: {
            method: req.method,
            path: req.path,
            query: req.query,
            statusCode: res.statusCode
          },
          result: result,
          errorMessage: data.error || null
        });
      } catch (error) {
        console.error('Audit logging error:', error);
      }
    });

    return originalJson(data);
  };

  next();
};

// Manual audit log function for specific events
exports.logAuditEvent = async (req, action, details, result = 'SUCCESS') => {
  try {
    const userId = req.user?._id || req.session?.userId || null;
    const username = req.user?.username || req.session?.username || 'anonymous';
    const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';

    await AuditLog.create({
      timestamp: new Date(),
      userId: userId,
      username: username,
      ipAddress: ipAddress,
      action: action,
      resource: details.resource || null,
      resourceId: details.resourceId || null,
      details: details,
      result: result,
      errorMessage: details.errorMessage || null
    });
  } catch (error) {
    console.error('Audit logging error:', error);
  }
};

