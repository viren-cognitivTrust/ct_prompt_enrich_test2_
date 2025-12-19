# Deployment Guide

## Prerequisites

- Node.js 18+
- MongoDB 7.0+
- Docker and Docker Compose (optional)

## Local Development Setup

1. **Install Dependencies**
   ```bash
   npm install
   cd client && npm install && cd ..
   ```

2. **Configure Environment**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` with your configuration:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb://localhost:27017/csv-analytics
   MONGODB_USER=admin
   MONGODB_PASSWORD=your-secure-password
   SESSION_SECRET=your-random-session-secret-here
   ALLOWED_ORIGINS=http://localhost:3000
   ```

3. **Start MongoDB**
   ```bash
   mongod
   ```

4. **Initialize Admin User**
   ```bash
   npm run init-admin
   ```

5. **Start Development Servers**
   ```bash
   npm run dev
   ```
   
   This starts both backend (port 5000) and frontend (port 3000).

## Docker Deployment

1. **Build and Start Services**
   ```bash
   docker-compose up -d
   ```

2. **Initialize Admin User**
   ```bash
   docker-compose exec app npm run init-admin
   ```

3. **View Logs**
   ```bash
   docker-compose logs -f app
   ```

4. **Stop Services**
   ```bash
   docker-compose down
   ```

## Production Deployment

### Security Checklist

- [ ] Change default admin password
- [ ] Set strong `SESSION_SECRET` (use `openssl rand -hex 32`)
- [ ] Configure MongoDB authentication
- [ ] Set up HTTPS/TLS certificates
- [ ] Configure reverse proxy (nginx/traefik)
- [ ] Set up firewall rules
- [ ] Enable MongoDB TLS encryption
- [ ] Configure automated backups
- [ ] Set up monitoring and alerting
- [ ] Review and update dependencies

### Environment Variables for Production

```env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb://user:password@mongodb-host:27017/csv-analytics?authSource=admin
MONGODB_USER=your-mongodb-user
MONGODB_PASSWORD=your-secure-mongodb-password
SESSION_SECRET=your-cryptographically-random-secret
ALLOWED_ORIGINS=https://your-domain.com
```

### Build Frontend for Production

```bash
cd client
npm run build
```

The built files will be in `client/build/` and will be served by the Express server in production mode.

### Running in Production

```bash
NODE_ENV=production npm start
```

## MongoDB Setup

### Without Authentication (Development)

```bash
mongod --dbpath /path/to/data
```

### With Authentication (Production)

1. Start MongoDB without auth:
   ```bash
   mongod --dbpath /path/to/data
   ```

2. Create admin user:
   ```javascript
   use admin
   db.createUser({
     user: "admin",
     pwd: "secure-password",
     roles: [ { role: "userAdminAnyDatabase", db: "admin" } ]
   })
   ```

3. Restart MongoDB with auth:
   ```bash
   mongod --auth --dbpath /path/to/data
   ```

4. Create application user:
   ```javascript
   use csv-analytics
   db.createUser({
     user: "app-user",
     pwd: "app-password",
     roles: [ { role: "readWrite", db: "csv-analytics" } ]
   })
   ```

## Reverse Proxy Configuration (Nginx)

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    ssl_protocols TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Monitoring

### Health Check Endpoint

The application exposes standard endpoints that can be monitored:
- `/api/auth/me` - Returns 401 if not authenticated, 200 if authenticated

### Log Monitoring

Monitor application logs for:
- Failed login attempts
- Authorization failures
- Rate limit violations
- Error patterns

### Database Monitoring

Monitor MongoDB for:
- Connection pool usage
- Query performance
- Storage usage
- Replication lag (if applicable)

## Backup Strategy

### Manual Backup

```bash
mongodump --uri="mongodb://user:password@host:27017/csv-analytics" --out=/backup/path
```

### Automated Backup (Cron)

```bash
0 2 * * * mongodump --uri="mongodb://user:password@host:27017/csv-analytics" --out=/backup/$(date +\%Y-\%m-\%d)
```

### Restore

```bash
mongorestore --uri="mongodb://user:password@host:27017/csv-analytics" /backup/path
```

## Troubleshooting

### MongoDB Connection Issues

- Verify MongoDB is running: `mongosh --eval "db.version()"`
- Check connection string format
- Verify authentication credentials
- Check firewall rules

### Session Issues

- Verify `SESSION_SECRET` is set
- Check MongoDB session store connection
- Verify cookie settings match environment

### CORS Issues

- Verify `ALLOWED_ORIGINS` includes frontend URL
- Check browser console for CORS errors
- Verify credentials are included in requests

### File Upload Issues

- Check `uploads/` directory permissions
- Verify file size limits
- Check disk space availability

## Scaling

### Horizontal Scaling

- Use load balancer (nginx/HAProxy)
- Share session store (Redis or MongoDB)
- Use MongoDB replica set for high availability

### Vertical Scaling

- Increase Node.js memory limit: `NODE_OPTIONS="--max-old-space-size=2048"`
- Increase MongoDB connection pool size
- Add more CPU/memory resources

## Maintenance

### Regular Tasks

- Weekly: Review audit logs
- Monthly: Update dependencies (`npm audit fix`)
- Quarterly: Test backup restoration
- Annually: Security audit and penetration testing

### Dependency Updates

```bash
npm audit
npm update
npm audit fix
```

### Database Maintenance

```bash
# Compact database
mongosh --eval "db.runCommand({compact: 'interactionlogs'})"

# Check database size
mongosh --eval "db.stats()"
```

