// Error handling middleware (SR-005-16 to SR-005-20)
exports.errorHandler = (err, req, res, next) => {
  // Log detailed error server-side
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    userId: req.user?.id || req.session?.userId,
    ip: req.ip
  });

  // Return generic error message to user
  const statusCode = err.statusCode || 500;
  const message = statusCode === 500 
    ? 'An internal error occurred' 
    : err.message || 'An error occurred';

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { details: err.message })
  });
};

