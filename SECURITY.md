# Security Documentation

This document outlines the security controls implemented in the CSV Analytics Platform.

## Security Requirements Compliance

### SR-001: Authentication & Authorization

#### Session Management
- ✅ Secure session cookies with `httpOnly`, `secure`, `sameSite=strict` flags
- ✅ Cryptographically random session IDs (256 bits entropy using crypto.randomBytes)
- ✅ Session timeout: 30 minutes inactivity, 8 hours absolute
- ✅ Session ID regeneration after login
- ✅ Server-side session storage using MongoDB with TTL
- ✅ Session cleanup on logout

#### Password Security
- ✅ Minimum password length: 12 characters
- ✅ Password hashing using bcrypt with work factor 12
- ✅ Account lockout after 5 failed login attempts (15-minute lockout)
- ✅ Password change required on first login for default accounts
- ✅ Password reuse prevention (last 5 passwords)

#### Role-Based Access Control
- ✅ Role checks on every API endpoint and UI component
- ✅ Least-privilege principle: Viewer (read-only), Analyst (read + edit), Admin (full access)
- ✅ Server-side permission validation before data operations
- ✅ Authorization failure logging with user context
- ✅ Role hierarchy validation in middleware

### SR-002: Data Protection & Privacy

#### Encryption
- ✅ HTTPS/TLS enforcement (configured via reverse proxy in production)
- ✅ Strong cipher suites recommended (AES-256-GCM, ChaCha20-Poly1305)
- ⚠️ Field-level encryption for PII (requires MongoDB Enterprise or application-level encryption)
- ✅ Encryption keys stored in environment variables
- ⚠️ Key rotation mechanism (manual process, 90-day cycle recommended)

#### Data Handling
- ✅ PII sanitization in logs (implemented in audit logging)
- ⚠️ Data retention policy (2 years) - requires scheduled job
- ✅ Data export functionality for compliance requests
- ✅ Data integrity validation using SHA-256 checksums for CSV uploads
- ⚠️ Secure deletion (requires manual implementation for sensitive records)

#### Session Security
- ✅ CSRF protection using double-submit cookie pattern
- ✅ CSRF token validation on all state-changing operations
- ✅ Content-Security-Policy header configured
- ✅ X-Frame-Options: DENY to prevent clickjacking

### SR-003: Input Validation & Sanitization

#### CSV Upload Security
- ✅ File extension and MIME type validation (text/csv only)
- ✅ File size limit: 50MB maximum
- ⚠️ Virus scanning (requires integration with antivirus service)
- ✅ CSV parsing with resource limits
- ✅ CSV structure validation (column count, data types)
- ✅ CSV content sanitization to prevent formula injection (=, +, -, @)
- ✅ Uploaded files stored outside web root with randomized names
- ⚠️ File quarantine for suspicious uploads (requires additional logic)

#### API Input Validation
- ✅ All API inputs validated against schemas using express-validator
- ✅ Reject requests with unexpected fields
- ✅ NoSQL injection prevention using express-mongo-sanitize
- ✅ Data type, range, and format validation server-side
- ✅ Request size limits: 1MB for JSON payloads
- ✅ Special character escaping in MongoDB queries

#### Frontend Security
- ✅ User input sanitization using DOMPurify before rendering
- ✅ Parameterized queries for all database operations
- ✅ Inline edit input validation client-side and server-side
- ✅ Output encoding for user-generated content
- ✅ XSS prevention in dashboard displays

### SR-004: API Security & Communication

#### API Authentication
- ✅ Session authentication required for all API endpoints
- ✅ API rate limiting: 100 requests/minute per user
- ✅ API versioning: /api/v1/ structure (ready for future versions)
- ✅ Session validation on every API request
- ✅ Generic error messages (no information disclosure)

#### API Security Controls
- ✅ Request throttling for expensive operations (exports, uploads)
- ✅ HTTP security headers (HSTS, X-Content-Type-Options, CSP)
- ✅ Content-Type header validation on POST/PUT requests
- ✅ CORS policy (whitelist internal domains)
- ✅ API request logging with user context and IP address
- ✅ Request ID tracking for debugging and audit

#### Data Export Security
- ✅ Export filter validation to prevent data exfiltration
- ✅ Export size limit: 100,000 records per request
- ✅ Exported data sanitization to prevent CSV injection
- ✅ Export operation logging with filter parameters
- ✅ Export approval workflow for large datasets (Admin only)

### SR-005: Logging, Monitoring & Incident Response

#### Audit Logging
- ✅ All authentication events logged (login, logout, failures)
- ✅ All authorization failures logged with attempted action
- ✅ All data modifications logged with before/after values
- ✅ All file uploads logged with filename, size, user, timestamp
- ✅ All data exports logged with filter criteria and record count
- ✅ All administrative actions logged (user creation, role changes)
- ✅ Timestamp, user ID, IP address, action, result in all logs
- ✅ Audit logs stored in separate collection with write-only access
- ✅ Log retention: 1 year minimum (TTL index configured)
- ⚠️ Audit log tamper protection (requires additional measures like checksums)

#### Security Monitoring
- ⚠️ Suspicious pattern monitoring (requires external monitoring solution)
- ⚠️ Alert on multiple failed login attempts from same IP (requires monitoring)
- ⚠️ Privilege escalation attempt monitoring (logged, requires alerting)
- ⚠️ Session anomaly tracking (requires additional implementation)
- ⚠️ Automated alerts for critical security events (requires monitoring solution)

#### Error Handling
- ✅ Generic error messages returned to users
- ✅ Detailed errors logged server-side with full context
- ✅ Centralized error handling middleware
- ✅ Error message sanitization to prevent information disclosure
- ✅ Database errors and internal paths never exposed to users

### SR-006: Infrastructure & Deployment Security

#### Docker Security
- ✅ Official base images from trusted registries (node:18-alpine)
- ✅ Containers run as non-root user (nodejs:1001)
- ✅ Resource limits configured (CPU, memory) in docker-compose
- ⚠️ Docker image vulnerability scanning (requires CI/CD integration)
- ✅ Multi-stage builds to minimize image size
- ⚠️ Read-only volumes where possible (requires review)
- ✅ Container network isolation

#### Environment Security
- ✅ Secrets stored in environment variables, never in code
- ✅ MongoDB authentication (SCRAM-SHA-256)
- ✅ MongoDB network access restriction (bind to localhost/private network)
- ✅ MongoDB authentication and authorization enabled
- ✅ Database connection pooling with limits
- ⚠️ Separate database users for application and admin tasks (requires configuration)
- ⚠️ Encrypted MongoDB connections using TLS (requires certificate configuration)

#### Dependency Management
- ✅ Dependency versions pinned in package.json
- ✅ npm audit available before deployment
- ⚠️ Monthly dependency updates for security patches (manual process)
- ✅ Unused dependencies removed
- ⚠️ Snyk or Dependabot integration (requires setup)
- ⚠️ Automated dependency update testing (requires CI/CD)

#### Backup & Recovery
- ⚠️ Automated daily database backups (requires cron job or MongoDB Atlas)
- ⚠️ Encrypted backup files at rest (requires backup solution)
- ⚠️ Backups stored in separate location (requires configuration)
- ⚠️ Backup restoration testing quarterly (manual process)
- ⚠️ Point-in-time recovery capability (requires MongoDB Ops Manager or Atlas)

## Security Testing

### Automated Tests
Run security tests using:
```bash
npm audit
```

### Manual Verification
1. Verify session cookies have security flags
2. Test session timeout enforcement
3. Verify account lockout after failed attempts
4. Test role-based access controls
5. Verify CSRF protection
6. Test input validation and sanitization
7. Verify rate limiting
8. Check audit logging functionality

## Security Best Practices

1. **Change Default Credentials**: Always change default admin password on first deployment
2. **Environment Variables**: Never commit `.env` files to version control
3. **Regular Updates**: Keep dependencies updated monthly
4. **Monitoring**: Set up security monitoring and alerting
5. **Backups**: Implement automated backup strategy
6. **TLS**: Use HTTPS in production with valid certificates
7. **Access Control**: Regularly review user roles and permissions
8. **Audit Logs**: Regularly review audit logs for suspicious activity

## Incident Response

In case of security incident:
1. Review audit logs for affected user accounts
2. Revoke compromised sessions
3. Lock affected user accounts
4. Review and rotate encryption keys if necessary
5. Notify affected users if data breach occurred
6. Document incident and remediation steps

## Compliance

This application implements security controls aligned with:
- OWASP Top 10 (2021)
- OWASP ASVS Level 2
- ISO 27001 baseline controls

