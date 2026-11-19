#!/bin/bash
# =============================================
#   SchoolSoftware - One Click Setup & Run
#   Just run: chmod +x run.sh && ./run.sh
# =============================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo "============================================"
echo "  SchoolSoftware - One Click Setup & Run"
echo "============================================"
echo ""
echo "Project: $SCRIPT_DIR"
echo ""

# Check if already setup
if [ -f "backend/venv/bin/activate" ] && [ -d "frontend/node_modules" ]; then
    echo "[INFO] Project already set up. Starting servers..."
else
    echo "============================================"
    echo "  Running First Time Setup..."
    echo "============================================"
    echo ""

    # Check prerequisites
    if ! command -v python3 &> /dev/null; then
        echo "[ERROR] Python3 not found! Install: sudo apt install python3 python3-venv"
        exit 1
    fi
    if ! command -v node &> /dev/null; then
        echo "[ERROR] Node.js not found! Install: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs"
        exit 1
    fi

    # Backend
    echo "[1/5] Setting up backend..."
    cd "$SCRIPT_DIR/backend"
    python3 -m venv venv 2>/dev/null || true
    source venv/bin/activate
    pip install -r requirements.txt -q

    # Database
    echo "[2/5] Setting up database..."
    DB_NAME=$(grep -E "^DB_NAME=" .env | cut -d'=' -f2 2>/dev/null || echo "schoolsoftware")
    DB_USER=$(grep -E "^DB_USER=" .env | cut -d'=' -f2 2>/dev/null || echo "postgres")
    DB_PASS=$(grep -E "^DB_PASS=" .env | cut -d'=' -f2 2>/dev/null || echo "postgres")
    DB_HOST=$(grep -E "^DB_HOST=" .env | cut -d'=' -f2 2>/dev/null || echo "localhost")
    DB_PORT=$(grep -E "^DB_PORT=" .env | cut -d'=' -f2 2>/dev/null || echo "5432")

    export PGPASSWORD="$DB_PASS"
    DB_EXISTS=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" 2>/dev/null || echo "")
    if [ "$DB_EXISTS" != "1" ]; then
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -c "CREATE DATABASE $DB_NAME;" 2>/dev/null
        echo "      [OK] Database created"
    else
        echo "      [OK] Database exists"
    fi
    unset PGPASSWORD

    # Migrations
    echo "[3/5] Running migrations..."
    python manage.py makemigrations --noinput 2>/dev/null || true
    python manage.py migrate --noinput

    # Admin user
    echo "[4/5] Creating admin user..."
    python3 -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()
from apps.accounts.models import User
if not User.objects.filter(username='admin').exists():
    User.objects.create_superuser('admin', 'admin@school.com', 'admin123', role='ADMIN')
    print('      [OK] Admin created')
else:
    print('      [OK] Admin exists')
" 2>/dev/null

    # Frontend
    echo "[5/5] Setting up frontend..."
    cd "$SCRIPT_DIR/frontend"
    npm install --silent 2>/dev/null

    echo ""
    echo "============================================"
    echo "  Setup Complete!"
    echo "============================================"
fi

# =============================================
#   Start Servers
# =============================================
echo ""
echo "============================================"
echo "  Starting SchoolSoftware..."
echo "============================================"
echo ""
echo "[1/2] Starting Backend on port 8000..."
cd "$SCRIPT_DIR/backend"
source venv/bin/activate 2>/dev/null || true
python manage.py runserver 0.0.0.0:8000 &
BACKEND_PID=$!
sleep 3

echo "[2/2] Starting Frontend on port 5173..."
cd "$SCRIPT_DIR/frontend"
npm run dev &
FRONTEND_PID=$!

echo ""
echo "============================================"
echo "  SchoolSoftware is Running!"
echo "============================================"
echo ""
echo "  Backend:  http://localhost:8000"
echo "  Frontend: http://localhost:5173"
echo "  Admin:    admin / admin123"
echo ""
echo "  Press Ctrl+C to stop all servers"
echo "============================================"
echo ""

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo ''; echo 'Servers stopped.'; exit" SIGINT SIGTERM
wait
