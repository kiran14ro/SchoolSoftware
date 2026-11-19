#!/bin/bash
set -e

# =============================================
#   SchoolSoftware - Universal Setup Script
#   Works on ANY computer - no hardcoded paths
# =============================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo "============================================"
echo "  SchoolSoftware - First Time Setup"
echo "============================================"
echo ""
echo "Project Location: $SCRIPT_DIR"
echo ""

# =============================================
#   Step 1: Check Prerequisites
# =============================================
echo "[CHECK] Checking prerequisites..."
echo ""

# Check Python
if ! command -v python3 &> /dev/null; then
    echo "[ERROR] Python3 is NOT installed!"
    echo "Install: sudo apt install python3 python3-pip python3-venv (Ubuntu/Debian)"
    echo "  or: brew install python3 (macOS)"
    exit 1
fi
PYVER=$(python3 --version 2>&1 | awk '{print $2}')
echo "[OK] Python $PYVER found"

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js is NOT installed!"
    echo "Install: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs"
    echo "  or: brew install node (macOS)"
    exit 1
fi
NODEVER=$(node --version)
echo "[OK] Node.js $NODEVER found"

# Check PostgreSQL
if ! command -v psql &> /dev/null; then
    echo "[ERROR] PostgreSQL client (psql) is NOT installed!"
    echo "Install: sudo apt install postgresql postgresql-client (Ubuntu/Debian)"
    echo "  or: brew install postgresql (macOS)"
    exit 1
fi
echo "[OK] PostgreSQL found"

# Check pg_isready
if ! pg_isready &> /dev/null; then
    echo "[WARNING] PostgreSQL server may not be running."
    echo "Try: sudo systemctl start postgresql"
fi

echo ""
echo "============================================"
echo "  All prerequisites OK!"
echo "============================================"
echo ""

# =============================================
#   Step 2: Setup Backend
# =============================================
echo "[1/6] Setting up backend..."
cd "$SCRIPT_DIR/backend"

# Create virtual environment
if [ ! -d "venv" ]; then
    echo "      Creating Python virtual environment..."
    python3 -m venv venv
    echo "      [OK] Virtual environment created"
else
    echo "      [OK] Virtual environment already exists"
fi

# Activate
source venv/bin/activate

echo "[2/6] Installing Python packages..."
pip install -r requirements.txt -q
echo "      [OK] Python packages installed"

# =============================================
#   Step 3: Create Database
# =============================================
echo "[3/6] Setting up database..."

# Read database config from .env
DB_NAME="schoolsoftware"
DB_USER="postgres"
DB_PASS="postgres"
DB_HOST="localhost"
DB_PORT="5432"

if [ -f ".env" ]; then
    DB_NAME=$(grep -E "^DB_NAME=" .env | cut -d'=' -f2 || echo "schoolsoftware")
    DB_USER=$(grep -E "^DB_USER=" .env | cut -d'=' -f2 || echo "postgres")
    DB_PASS=$(grep -E "^DB_PASS=" .env | cut -d'=' -f2 || echo "postgres")
    DB_HOST=$(grep -E "^DB_HOST=" .env | cut -d'=' -f2 || echo "localhost")
    DB_PORT=$(grep -E "^DB_PORT=" .env | cut -d'=' -f2 || echo "5432")
fi

# Create database if it doesn't exist
echo "      Creating database $DB_NAME..."
export PGPASSWORD="$DB_PASS"
DB_EXISTS=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" 2>/dev/null || echo "")

if [ "$DB_EXISTS" != "1" ]; then
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -c "CREATE DATABASE $DB_NAME;" 2>/dev/null
    if [ $? -eq 0 ]; then
        echo "      [OK] Database created"
    else
        echo "[ERROR] Failed to create database!"
        echo "Make sure PostgreSQL is running and credentials are correct."
        exit 1
    fi
else
    echo "      [OK] Database already exists"
fi
unset PGPASSWORD

# =============================================
#   Step 4: Run Migrations
# =============================================
echo "[4/6] Running migrations..."
python manage.py makemigrations --noinput 2>/dev/null || true
python manage.py migrate --noinput
echo "      [OK] Migrations applied"

# =============================================
#   Step 5: Create Admin User
# =============================================
echo "[5/6] Creating admin user..."
python3 -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()
from apps.accounts.models import User
if not User.objects.filter(username='admin').exists():
    User.objects.create_superuser('admin', 'admin@school.com', 'admin123', role='ADMIN')
    print('      [OK] Admin user created')
else:
    print('      [OK] Admin user already exists')
" 2>/dev/null
echo ""

# =============================================
#   Step 6: Setup Frontend
# =============================================
echo "[6/6] Setting up frontend..."
cd "$SCRIPT_DIR/frontend"

if [ ! -d "node_modules" ]; then
    echo "      Installing npm packages..."
    npm install --silent
    echo "      [OK] npm packages installed"
else
    echo "      [OK] npm packages already installed"
fi

# =============================================
#   Generate start.sh
# =============================================
echo ""
echo "[BONUS] Generating start script..."

cat > "$SCRIPT_DIR/start.sh" << 'STARTEOF'
#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
echo "============================================"
echo "  SchoolSoftware - Starting servers..."
echo "============================================"
echo ""
echo "[1/2] Starting Django Backend on port 8000..."
cd "$SCRIPT_DIR/backend"
source venv/bin/activate 2>/dev/null || true
python manage.py runserver 0.0.0.0:8000 &
BACKEND_PID=$!
sleep 3
echo "[2/2] Starting React Frontend on port 5173..."
cd "$SCRIPT_DIR/frontend"
npm run dev &
FRONTEND_PID=$!
echo ""
echo "============================================"
echo "  Servers Running!"
echo "  Backend:  http://localhost:8000"
echo "  Frontend: http://localhost:5173"
echo "  Admin:    admin / admin123"
echo "  Press Ctrl+C to stop all servers"
echo "============================================"
echo ""
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" SIGINT SIGTERM
wait
STARTEOF
chmod +x "$SCRIPT_DIR/start.sh"

# Generate stop.sh
cat > "$SCRIPT_DIR/stop.sh" << 'STOPEOF'
#!/bin/bash
echo "Stopping SchoolSoftware servers..."
pkill -f "manage.py runserver" 2>/dev/null || true
pkill -f "npm run dev" 2>/dev/null || true
pkill -f "node.*vite" 2>/dev/null || true
echo "Servers stopped."
STOPEOF
chmod +x "$SCRIPT_DIR/stop.sh"

# =============================================
#   Done!
# =============================================
echo ""
echo "============================================"
echo "  Setup Complete!"
echo "============================================"
echo ""
echo "  Admin Login: admin / admin123"
echo ""
echo "  To start the project:"
echo "    ./start.sh"
echo ""
echo "  To stop the project:"
echo "    ./stop.sh"
echo ""
echo "============================================"
echo ""
