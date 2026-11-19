#!/usr/bin/env bash
# One-time Ubuntu VPS setup for SchoolSoftware (gunicorn + nginx + systemd).
# Run as root after copying the project to /var/www/schoolsoftware.
set -euo pipefail

APP_DIR="/var/www/schoolsoftware"
cd "$APP_DIR"

read -rp "Domain (e.g. school.example.com): " DOMAIN
read -rp "PostgreSQL user [schooluser]: " DB_USER; DB_USER="${DB_USER:-schooluser}"
read -rsp "PostgreSQL password: " DB_PASS; echo
DB_PASS_ENC=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe=''))" "$DB_PASS")
DJANGO_SECRET=$(openssl rand -hex 32)

echo "[1/7] Installing system packages..."
apt-get update -qq
apt-get install -y -qq python3 python3-venv python3-pip postgresql postgresql-client \
    redis-server nginx nodejs npm curl openssl \
    libpango-1.0-0 libpangoft2-1.0-0 libcairo2 libgdk-pixbuf-2.0-0 shared-mime-info

echo "[2/7] Creating database and user..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1 \
    || sudo -u postgres psql -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS';"
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='schoolsoftware'" | grep -q 1 \
    || sudo -u postgres createdb -O "$DB_USER" schoolsoftware

echo "[3/7] Writing backend/.env.production..."
cat > backend/.env.production <<EOF
SECRET_KEY=$DJANGO_SECRET
DEBUG=False
ALLOWED_HOSTS=$DOMAIN,www.$DOMAIN
FRONTEND_URL=https://$DOMAIN
CORS_ALLOW_ALL_ORIGINS=False
CORS_ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
CSRF_TRUSTED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
DATABASE_URL=postgresql://$DB_USER:$DB_PASS_ENC@localhost:5432/schoolsoftware
DB_HOST=localhost
BACKUP_ROOT=$APP_DIR/backend/db_backups
REDIS_URL=redis://localhost:6379/0
USE_REDIS_CACHE=True
SECURE_SSL_REDIRECT=False
SECURE_HSTS_SECONDS=31536000
GEMINI_API_KEY=
OLLAMA_BASE_URL=http://localhost:11434
EOF
chmod 600 backend/.env.production

echo "[4/7] Installing backend dependencies + migrating..."
cd backend
python3 -m venv venv
source venv/bin/activate
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt
export DJANGO_ENV_FILE=.env.production
export DJANGO_SETTINGS_MODULE=config.settings_production
python manage.py migrate --noinput
python manage.py collectstatic --noinput
echo "Create the first admin account when prompted:"
python manage.py createsuperuser

echo "[5/7] Building frontend..."
cd ../frontend
npm ci
npm run build

echo "[6/7] Installing systemd service..."
cd "$APP_DIR"
cat > /etc/systemd/system/schoolsoftware.service <<EOF
[Unit]
Description=SchoolSoftware ERP (gunicorn)
After=network.target postgresql.service redis-server.service

[Service]
User=www-data
Group=www-data
WorkingDirectory=$APP_DIR/backend
Environment="DJANGO_ENV_FILE=.env.production"
Environment="DJANGO_SETTINGS_MODULE=config.settings_production"
Environment="PATH=$APP_DIR/backend/venv/bin"
# Logs go to journald (journalctl -u schoolsoftware -f). No root-owned log
# files under /var/log that www-data cannot write to.
ExecStart=$APP_DIR/backend/venv/bin/gunicorn config.wsgi:application --bind 127.0.0.1:8000 --workers 4 --timeout 120
Restart=always

[Install]
WantedBy=multi-user.target
EOF
mkdir -p backend/media backend/staticfiles backend/db_backups
chmod 700 backend/db_backups
chown -R www-data:www-data "$APP_DIR"
systemctl daemon-reload
systemctl enable --now postgresql redis-server schoolsoftware

echo "[7/7] Configuring nginx..."
cp deploy/nginx/vps.conf /etc/nginx/sites-available/schoolsoftware
sed -i "s/school.example.com/$DOMAIN/g" /etc/nginx/sites-available/schoolsoftware
ln -sf /etc/nginx/sites-available/schoolsoftware /etc/nginx/sites-enabled/schoolsoftware
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

read -rp "Enable HTTPS with Let's Encrypt now? [y/N] " SSL
if [[ "$SSL" =~ ^[Yy] ]]; then
    certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos --redirect
    sed -i 's/SECURE_SSL_REDIRECT=False/SECURE_SSL_REDIRECT=True/' backend/.env.production
    systemctl restart schoolsoftware
fi

echo "DONE. Open https://$DOMAIN/login"
echo "Run deploy/verify.sh https://$DOMAIN to check the deployment."
