# ZimClassifieds — Deployment Guide

## Prerequisites

- Ubuntu 22.04 LTS server (Hetzner CX31 or DigitalOcean Droplet — 4 vCPU, 8GB RAM)
- Domain registered: `zimclassifieds.co.zw`
- DNS A record pointing to server IP

---

## 1. Server Setup

```bash
# Update system
apt update && apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER

# Install Docker Compose
apt install docker-compose-plugin -y

# Install Git
apt install git -y

# Create app directory
mkdir -p /opt/zimclassifieds
cd /opt/zimclassifieds
```

---

## 2. Deploy Application

```bash
# Clone repository
git clone https://github.com/your-org/zimclassifieds.git .

# Copy and configure environment variables
cp .env.example .env
nano .env  # Fill in all required values

# Generate secure JWT secrets
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
# Copy output → JWT_SECRET
# Run again → JWT_REFRESH_SECRET

# Pull and start containers
docker compose pull
docker compose up -d --build

# Wait for DB to be ready, then run migrations
docker compose exec app npx prisma migrate deploy

# Seed initial data (categories, locations)
docker compose exec app npm run db:seed

# Verify all services are running
docker compose ps
```

---

## 3. SSL Certificate (Let's Encrypt)

```bash
# Get initial certificate
docker compose run certbot certonly \
  --webroot \
  -w /var/www/certbot \
  -d zimclassifieds.co.zw \
  -d www.zimclassifieds.co.zw \
  --email admin@zimclassifieds.co.zw \
  --agree-tos \
  --no-eff-email

# Restart nginx to load cert
docker compose restart nginx

# Set up auto-renewal (cron)
echo "0 12 * * * cd /opt/zimclassifieds && docker compose run certbot renew --quiet && docker compose restart nginx" | crontab -
```

---

## 4. Verify Deployment

```bash
# Health check
curl https://zimclassifieds.co.zw/api/health

# Expected response:
# {"status":"ok","services":{"database":"ok","redis":"ok"}}

# View logs
docker compose logs -f app
docker compose logs -f db
```

---

## 5. Configure Webhooks

### Paynow (EcoCash/OneMoney)
Set your result URL in Paynow dashboard:
```
https://zimclassifieds.co.zw/api/payments/webhook?gateway=paynow
```

### Stripe
```bash
# Install Stripe CLI locally for testing
stripe listen --forward-to localhost:3000/api/payments/webhook?gateway=stripe
```
Set webhook URL in Stripe dashboard:
```
https://zimclassifieds.co.zw/api/payments/webhook?gateway=stripe
```
Events to listen: `payment_intent.succeeded`, `payment_intent.payment_failed`

---

## 6. Backup Strategy

```bash
# Database backup (run daily via cron)
docker compose exec db pg_dump -U postgres zimclassifieds | gzip > /backups/db_$(date +%Y%m%d).sql.gz

# Upload to S3
aws s3 cp /backups/db_$(date +%Y%m%d).sql.gz s3://zimclassifieds-backups/

# Keep 30 days of backups
find /backups -name "*.sql.gz" -mtime +30 -delete
```

---

## 7. Monitoring

```bash
# Container resource usage
docker stats

# Application logs (follow)
docker compose logs -f --tail=100 app

# Database connections
docker compose exec db psql -U postgres -c "SELECT count(*) FROM pg_stat_activity WHERE datname='zimclassifieds';"

# Redis memory
docker compose exec redis redis-cli INFO memory | grep used_memory_human
```

---

## 8. Update Deployment (Zero Downtime)

```bash
cd /opt/zimclassifieds

# Pull latest code
git pull origin main

# Build new image
docker compose build app

# Restart with new image (Next.js handles this gracefully)
docker compose up -d --no-deps app

# Run any new migrations
docker compose exec app npx prisma migrate deploy

# Verify
curl https://zimclassifieds.co.zw/api/health
```

---

## 9. Scalability Plan (After 10K Users)

### Horizontal Scaling (Month 6-9)

```
Current (MVP):        1 App Server  →  1 DB  →  1 Redis
After 10K users:      2 App Servers →  1 DB Primary + 1 Read Replica → Redis Cluster

Nginx load balancing across app servers:
upstream nextjs_app {
    server app1:3000;
    server app2:3000;
    keepalive 32;
}
```

### Database Read Replica

```bash
# PostgreSQL read replica for search/browse queries
# Primary: writes + auth
# Replica: listing queries, search

# In app: use DATABASE_REPLICA_URL for read-only queries
# Prisma supports this natively with datasourceUrl per operation
```

### Search Engine Upgrade

```bash
# Replace PostgreSQL FTS with Meilisearch
# Single binary, 10x faster, typo-tolerant
docker run -d \
  --name meilisearch \
  -p 7700:7700 \
  -v meili_data:/meili_data \
  getmeili/meilisearch:latest

# Set in .env:
MEILISEARCH_URL=http://localhost:7700
MEILISEARCH_MASTER_KEY=your_master_key
```

### CDN for Images

```
Current: S3 direct URLs
Upgrade: Cloudflare Images or CloudFront

# Cloudflare Image Transform URL format:
# https://img.zimclassifieds.co.zw/cdn-cgi/image/width=320,height=240,fit=cover/listings/abc/photo.jpg
```

### Redis Clustering

```bash
# For session persistence across multiple app servers
# Redis Sentinel (3 nodes) or Redis Cloud
```

---

## 10. Security Checklist

- [x] JWT stored in memory (not localStorage)
- [x] Refresh tokens in httpOnly cookies
- [x] Rate limiting on all public endpoints
- [x] Phone validation (Zimbabwe format)
- [x] Input validation with Zod (server-side)
- [x] SQL injection prevention (Prisma ORM)
- [x] XSS prevention (React DOM escaping + CSP headers)
- [x] CSRF prevention (SameSite cookies)
- [x] Webhook signature verification (HMAC)
- [x] Admin routes protected by role check
- [x] Soft deletes (no permanent data loss)
- [x] Image type validation + size limits
- [x] No sensitive data in logs
- [ ] WAF (Cloudflare Pro — add when revenue supports $20/mo)
- [ ] DDoS protection (Cloudflare free tier covers basic attacks)
- [ ] Penetration test before processing real payments
- [ ] Enable Stripe Radar for fraud detection on card payments
