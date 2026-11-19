# SchoolSoftware

Student Billing Management System built with Django REST Framework + React + TypeScript.

## Features

- Student Management
- Fee Structure Management (class-wise fee setup)
- Invoice Generation (bulk generate for multiple students)
- Payment Recording (cash, bank, eSewa, Khalti, etc.)
- Receipt Generation (PDF)
- Outstanding Reports
- Collection Summary
- Excel Export

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Backend | Django + Django REST Framework |
| Frontend | React + TypeScript + Vite |
| Database | PostgreSQL |
| Cache | Redis |
| PDF | ReportLab |
| Excel | openpyxl |
| Styling | Tailwind CSS |
| Auth | JWT (SimpleJWT) |

## Project Structure

```
schoolSoftware/
├── backend/              # Django backend
│   ├── config/          # Settings, URLs, WSGI
│   ├── apps/
│   │   ├── accounts/    # User, Auth, JWT
│   │   ├── students/    # Student, Class, AcademicYear
│   │   ├── fees/        # FeeHead, FeeStructure, Invoice
│   │   ├── payments/    # Payment, PaymentItem
│   │   └── reports/     # Outstanding, Collection, Dashboard
│   └── requirements.txt
├── frontend/             # React + TypeScript
│   ├── src/
│   │   ├── api/         # API client
│   │   ├── components/  # Layout, UI components
│   │   ├── context/     # Auth context
│   │   ├── pages/       # All pages
│   │   └── types/       # TypeScript types
│   └── package.json
└── docker-compose.yml    # PostgreSQL + Redis
```

## Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+
- PostgreSQL 14+
- Redis (optional, for caching)

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# or
venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt

# Run migrations
python manage.py makemigrations accounts students fees payments
python manage.py migrate

# Create superuser
python manage.py createsuperuser

# Start server
python manage.py runserver
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```

### Docker Setup (Optional)

```bash
# Start PostgreSQL + Redis
docker-compose up -d db redis

# Then run backend
cd backend
python manage.py runserver
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/login/` | POST | JWT login |
| `/api/auth/profile/` | GET | Current user profile |
| `/api/students/` | GET/POST | Student list/create |
| `/api/fees/heads/` | GET/POST | Fee heads |
| `/api/fees/structure/` | GET/POST | Fee structures |
| `/api/fees/structure/bulk_create/` | POST | Bulk create structures |
| `/api/fees/invoices/` | GET/POST | Invoice list/create |
| `/api/fees/invoices/generate/` | POST | Generate invoices |
| `/api/fees/invoices/{id}/` | GET | Invoice detail |
| `/api/fees/invoices/{id}/add_refund/` | POST | Add refund |
| `/api/payments/` | GET | Payment list |
| `/api/payments/record/` | POST | Record payment |
| `/api/reports/dashboard/` | GET | Dashboard stats |
| `/api/reports/outstanding/` | GET | Outstanding report |
| `/api/reports/collection/` | GET | Collection summary |

## Default Login

- **Username:** admin
- **Password:** admin123

## Environment Variables

Create `.env` file in backend directory:

```
SECRET_KEY=your-secret-key
DATABASE_URL=postgresql://user:pass@localhost:5432/schoolsoftware
REDIS_URL=redis://localhost:6379/0
```

## Color Theme

Your SchoolSoftware project uses the following color palette:

| Element    | Color       |
| ---------- | ----------- |
| Primary    | **#2563EB** |
| Secondary  | **#3B82F6** |
| Success    | **#10B981** |
| Warning    | **#F59E0B** |
| Danger     | **#EF4444** |
| Background | **#F8FAFC** |
| Card       | **#FFFFFF** |
| Sidebar    | **#1E3A8A** |
| Text       | **#1F2937** |
| Border     | **#E5E7EB** |
