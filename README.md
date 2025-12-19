# CSV Analytics Platform

A secure, full-stack web application for uploading, analyzing, and managing customer interaction logs with comprehensive security controls and role-based access.

## Security Features

- **Authentication & Authorization**: Secure session management, password policies, RBAC
- **Data Protection**: Encryption at rest and in transit, PII handling
- **Input Validation**: Comprehensive sanitization, NoSQL injection prevention, XSS protection
- **API Security**: Rate limiting, CSRF protection, request validation
- **Audit Logging**: Comprehensive event tracking for compliance
- **Infrastructure Security**: Docker security best practices, non-root containers

## Tech Stack

- **Backend**: Node.js, Express.js, MongoDB
- **Frontend**: React with TypeScript
- **Security**: Helmet, express-rate-limit, bcrypt, CSRF protection
- **Session Management**: express-session with MongoDB store

## Prerequisites

- Node.js 18+
- MongoDB 7.0+
- Docker (optional, for containerized deployment)

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   cd client && npm install && cd ..
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. Start MongoDB (if not using Docker):
   ```bash
   mongod
   # Or with authentication:
   mongod --auth
   ```

5. Initialize admin user:
   ```bash
   npm run init-admin
   ```
   Default credentials: `admin` / `Admin@12345678` (change immediately!)

6. Start the server:
   ```bash
   npm run server
   ```

7. Start the client (in another terminal):
   ```bash
   npm run client
   ```

8. Or run both together:
   ```bash
   npm run dev
   ```

## Docker Deployment

```bash
docker-compose up -d
```

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user
- `POST /api/auth/change-password` - Change password
- `GET /api/auth/csrf-token` - Get CSRF token

### Users (Admin only)
- `GET /api/users` - List all users
- `POST /api/users` - Create user
- `PATCH /api/users/:id/role` - Update user role
- `DELETE /api/users/:id` - Delete user

### CSV Upload (Analyst, Admin)
- `POST /api/csv/upload` - Upload CSV file
- `GET /api/csv/uploads` - Get upload history

### Analytics
- `GET /api/analytics/dashboard` - Get dashboard metrics
- `GET /api/analytics/logs` - Get interaction logs
- `GET /api/analytics/logs/:id` - Get single log
- `PUT /api/analytics/logs/:id` - Update log (Analyst, Admin)

### Export (Analyst, Admin)
- `GET /api/export/csv` - Export data to CSV

### Audit Logs (Admin only)
- `GET /api/audit` - Get audit logs

## Security Requirements Compliance

This application implements security controls aligned with:
- OWASP Top 10 (2021)
- OWASP ASVS Level 2
- ISO 27001 baseline controls

See the security requirements document for detailed implementation.

## Development

```bash
# Run server in development mode
npm run server

# Run with nodemon (auto-restart)
npm run dev
```

## Testing

```bash
# Run security audit
npm run audit

# Run tests (when implemented)
npm test
```

## License

ISC

