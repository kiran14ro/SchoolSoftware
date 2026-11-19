# Volume 23: Deployment

## Overview

This document covers deployment strategies, environment setup, and infrastructure requirements for SchoolSoftware ERP.

## System Requirements

### Production Minimum
- **OS**: Linux (Ubuntu 22.04 LTS recommended) or Windows Server
- **CPU**: 4 cores minimum, 8+ recommended
- **RAM**: 8GB minimum, 16GB+ recommended
- **Storage**: 50GB+ SSD
- **Python**: 3.10+
- **Node.js**: 18+
- **PostgreSQL**: 14+
- **Redis**: 7+
- **Nginx**: As reverse proxy
- **Gunicorn**: ASGI/WSGI server for Django

### Docker Setup

**docker-compose.yml** (Development/Testing):
```yaml
version: '3.8'
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: schoolsoftware
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  backend:
    build: ./backend
    command: python manage.py runserver 0.0.0.0:8000
    volumes:
      - ./backend:/app
    ports:
      - "8000:8000"
    depends_on:
      - db
      - redis
    environment:
      DATABASE_URL: postgresql://postgres:postgres@db:5432/schoolsoftware
      REDIS_URL: redis://redis:6379/0
```

### Quick Start Scripts

**Windows** (`start.bat`):
- Activates Python venv
- Starts Django dev server on port 8000
- Starts Vite dev server on port 3000

**Windows Setup** (`setup.bat`):
- Creates Python virtual environment
- Installs Python dependencies
- Runs migrations
- Creates admin superuser
- Installs frontend packages

## Deployment Steps

### 1. Backend Deployment

```bash
# Clone repository
git clone <repo-url> /var/www/schoolsoftware
cd /var/www/schoolsoftware/backend

# Create virtual environment
python -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Environment variables
cp .env.example .env
# Edit .env with production settings

# Run migrations
python manage.py migrate
python manage.py collectstatic

# Create superuser
python manage.py createsuperuser

# Start with Gunicorn
gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 4
```

### 2. Frontend Deployment

```bash
cd /var/www/schoolsoftware/frontend

# Install dependencies
npm install

# Build for production
npm run build

# Serve dist/ folder via Nginx or static server
```

### 3. Nginx Configuration

```nginx
server {
    listen 80;
    server_name schoolsoftware.local;

    # Frontend
    location / {
        root /var/www/schoolsoftware/frontend/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
    }

    # Backend API
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # Media files
    location /media/ {
        alias /var/www/schoolsoftware/backend/media/;
    }

    # Static files
    location /static/ {
        alias /var/www/schoolsoftware/backend/staticfiles/;
    }
}
```

### 4. Systemd Service (Backend)

Create `/etc/systemd/system/schoolsoftware.service`:
```ini
[Unit]
Description=SchoolSoftware Django
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/var/www/schoolsoftware/backend
Environment="PATH=/var/www/schoolsoftware/backend/venv/bin"
ExecStart=/var/www/schoolsoftware/backend/venv/bin/gunicorn config.wsgi:application --bind 127.0.0.1:8000 --workers 4

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable schoolsoftware
sudo systemctl start schoolsoftware
```

## Environment Variables

Create `backend/.env`:

```env
# Django
SECRET_KEY=your-secret-key-here
DEBUG=False
ALLOWED_HOSTS=yourdomain.com,www.yourdomain.com

# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/schoolsoftware

# Redis
REDIS_URL=redis://localhost:6379/0

# JWT
JWT_ACCESS_TOKEN_LIFETIME_HOURS=12
JWT_REFRESH_TOKEN_LIFETIME_DAYS=7

# Email (optional)
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your-email@gmail.com
EMAIL_HOST_PASSWORD=your-app-password
```

## Backup Strategy

The application includes a built-in backup module (`apps/backup_restore/`) that:
- Creates PostgreSQL dumps using `pg_dump`
- Stores backups in `backups/` directory
- Provides download and restore endpoints
- Accessible only to admin users

## Security Considerations

- Set `DEBUG=False` in production
- Use strong `SECRET_KEY`
- Configure `ALLOWED_HOSTS` properly
- Enable HTTPS (Let's Encrypt/Certbot)
- Use environment variables for secrets
- Enable PostgreSQL SSL connections
- Configure CORS to allow only trusted origins
- Use `IsAdminUser` for sensitive operations
- Regular database backups

## Monitoring

- Django logging configured via standard Python logging
- Celery monitoring via Flower (optional)
- PostgreSQL monitoring via pgAdmin or similar
- Server monitoring via Netdata, Prometheus, or similar

## Scaling

- **Horizontal**: Multiple Gunicorn workers, load balancer
- **Database**: Read replicas for reporting queries
- **Cache**: Redis cluster for session and cache layer
- **Static files**: CDN for frontend assets and media
- **Celery**: Multiple worker nodes for async tasks
