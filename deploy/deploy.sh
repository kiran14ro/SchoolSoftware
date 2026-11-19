#!/usr/bin/env bash
# Update an existing VPS deployment. Run from the project root on the server.
set -euo pipefail

APP_DIR="/var/www/schoolsoftware"
cd "$APP_DIR"

git pull --ff-only

cd backend
source venv/bin/activate
export DJANGO_ENV_FILE=.env.production
export DJANGO_SETTINGS_MODULE=config.settings_production
pip install --quiet -r requirements.txt
python manage.py migrate --noinput
python manage.py collectstatic --noinput

cd ../frontend
npm ci
npm run build

cd ..
chown -R www-data:www-data "$APP_DIR"
systemctl restart schoolsoftware
nginx -t && systemctl reload nginx

echo "Deployed. Run: $APP_DIR/deploy/verify.sh https://your-domain.com"
