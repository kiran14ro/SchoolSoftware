#!/usr/bin/env python3
"""Generate the SchoolSoftware project presentation (.pptx).

Usage:
    python3 tools/build_presentation.py [output.pptx]

The deck is built entirely from editable PowerPoint shapes using
``tools/ppt_design.py``. Source of truth: the SchoolSoftware repository
(README, docs/ volumes 1-25, Django backend, React frontend, deployment
scripts and the working UI screenshot).
"""

import os
import sys

from pptx.enum.text import PP_ALIGN
from pptx.util import Inches

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from ppt_design import (  # noqa: E402
    C, SW, SH, arrow, background, blank, box, bullets, card, chip, cover, divider, flow,
    footer, header, kpi, new_deck, notes, oval, rich_text, side_note,
    stat_strip, table, txt,
)

DEFAULT_OUTPUT = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "SchoolSoftware_Project_Presentation.pptx",
)

prs = new_deck()


def n():
    """Next slide number (keeps numbering correct when slides are inserted)."""
    return len(prs.slides._sldIdLst) + 1


SCREEN_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "screenshots")


def screenshot(s, filename, x, y, w, label, caption):
    """Embed a live UI screenshot with a framed card and a short caption."""
    path = os.path.join(SCREEN_DIR, filename)
    h = w * 0.7  # captured at 1440 x 1008
    box(s, x - 0.07, y - 0.07, w + 0.14, h + 0.60, C["card"], radius=0.05,
        stroke=C["border"], stroke_w=0.75, shdw=True)
    s.shapes.add_picture(path, Inches(x), Inches(y), width=Inches(w))
    txt(s, x, y + h + 0.10, w, 0.24, label, size=11.4, color=C["navy_deep"],
        bold=True)
    txt(s, x, y + h + 0.34, w, 0.18, caption, size=8.6, color=C["muted"])


# ---------------------------------------------------------------------------
# 01 - Cover
# ---------------------------------------------------------------------------
s = blank(prs)
cover(
    s,
    "Project presentation  /  2026",
    "SchoolSoftware\nSchool Management ERP",
    "One platform for admissions, academics, fees, accounting, payroll, library,\ntransport, hostel, inventory and reporting.",
    ["Django REST Framework", "React + TypeScript", "PostgreSQL + Redis", "Docker Ready"],
)
notes(s, "Introduce SchoolSoftware as a full-school ERP. The original need was student "
         "billing; the platform has since grown into an integrated school operations suite.")

# ---------------------------------------------------------------------------
# 02 - Agenda
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Presentation map", "What this deck covers",
       "From the business problem to the deployed system - and what comes next.")
agenda = [
    ("01", "Vision & Scope", "The problem, the product and the people it serves", C["primary"]),
    ("02", "Architecture & Data", "Tech stack, system design, database and security", C["violet"]),
    ("03", "Core School Modules", "Admissions, students, academics, attendance and exams", C["cyan"]),
    ("04", "Finance & Operations", "Fees, payments, accounting, payroll, library, transport, hostel", C["success"]),
    ("05", "Delivery & Roadmap", "Reports, deployment, current status and next steps", C["warning"]),
    ("06", "Feature & Role Reference", "Every capability mapped to the people who use it", C["primary"]),
    ("07", "Live UI Gallery", "Real screens from the running application", C["success"]),
]
for i, (num, title, desc, accent) in enumerate(agenda):
    y = 1.78 + i * 0.72
    box(s, 0.72, y, 11.88, 0.62, C["card"], radius=0.07, stroke=C["border"],
        stroke_w=0.75)
    box(s, 0.72, y, 0.09, 0.62, accent, radius=0.15)
    txt(s, 0.98, y + 0.10, 0.75, 0.4, num, size=17, color=accent, bold=True,
        font="Arial")
    txt(s, 1.86, y + 0.06, 3.5, 0.28, title, size=13.2, color=C["navy_deep"],
        bold=True)
    txt(s, 1.86, y + 0.34, 9.9, 0.22, desc, size=9.8, color=C["muted"])
notes(s, "Seven sections. We keep the focus on what is implemented today, then close with "
         "an honest status view, the roadmap, a feature/role reference and real UI screens.")

# ---------------------------------------------------------------------------
# Section 01 - Vision & scope
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "01", "Vision & Scope",
        "From a billing need to a school-wide platform",
        "One student record, one financial truth, one place for every department - designed "
        "for the way Nepali schools actually work.",
        ["8 user roles", "BS dates", "Modular", "Scalable"])
notes(s, "Section one sets the context: why this product exists and how broad its scope is.")

# ---------------------------------------------------------------------------
# Executive snapshot
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Vision & scope", "SchoolSoftware in one slide",
       "A single source of truth for every school transaction, student and staff member.")
kpi(s, 0.72, 1.98, 2.82, 1.92, "25", "documentation volumes", C["primary"],
    "Full system design documentation")
kpi(s, 3.69, 1.98, 2.82, 1.92, "222", "Django model classes", C["violet"],
    "Across 23 local applications")
kpi(s, 6.66, 1.98, 2.82, 1.92, "116", "UI page components", C["cyan"],
    "Role-aware React screens")
kpi(s, 9.63, 1.98, 2.98, 1.92, "100+", "API endpoints", C["success"],
    "23 grouped API prefixes")
box(s, 0.72, 4.18, 11.89, 2.48, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75)
txt(s, 1.0, 4.42, 11.3, 0.36, "The idea", size=16, color=C["navy_deep"],
    bold=True, font="Arial")
txt(s, 1.0, 4.90, 11.25, 0.75,
    "Replace registers, spreadsheets and disconnected billing tools with one integrated system "
    "that connects the front office, accounts, teachers, students and parents - with an audit trail "
    "for every financial action.",
    size=12.4, color=C["text"], spacing=1.22)
stat_strip(s, 1.0, 5.78, 11.25, 0.64, [
    ("JWT", "secure sign-in"),
    ("PDF", "receipts & reports"),
    ("Excel", "import / export"),
    ("REST", "mobile-ready API"),
    ("Auto", "browser-close backups"),
], accent=C["primary"])
notes(s, "These numbers show the scale: a broad, documented product rather than a small "
         "billing script. Everything is built on one database and one permission model.")

# ---------------------------------------------------------------------------
# Problem and solution
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Vision & scope", "Why the project exists",
       "The day-to-day reality of a school made the need for integration obvious.")
box(s, 0.72, 1.98, 5.78, 4.62, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
box(s, 0.72, 1.98, 5.78, 0.09, C["danger"], radius=0.2)
txt(s, 1.0, 2.24, 5.2, 0.34, "Before: fragmented administration",
    size=15.5, color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 1.0, 2.80, 5.15, 3.5, [
    "Fee collection tracked in registers and spreadsheets",
    "No single view of a student's dues, payments and history",
    "Manual receipt writing and repeated data entry",
    "Reports assembled by hand at month- and year-end",
    "Weak visibility into staff payroll, inventory and library",
    "No consistent audit trail or role separation",
], size=12, gap=11)

box(s, 6.82, 1.98, 5.79, 4.62, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
box(s, 6.82, 1.98, 5.79, 0.09, C["success"], radius=0.2)
txt(s, 7.10, 2.24, 5.2, 0.34, "After: one connected platform",
    size=15.5, color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 7.10, 2.80, 5.15, 3.5, [
    "Student-centric records from admission to promotion",
    "Fee structures, invoices, collections and refunds linked",
    "Instant, numbered PDF receipts with reprint and cancel",
    "Live dashboards and exportable financial statements",
    "Staff, library, hostel, transport and inventory in the same system",
    "Role-based access plus audit and authentication logs",
], size=12, gap=11, bullet_color=C["success"])
notes(s, "Frame the product as an operational answer to fragmentation. Each 'before' pain "
         "maps to a concrete feature we will show later in the deck.")

# ---------------------------------------------------------------------------
# Who uses it
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Vision & scope", "Built for every person in a school",
       "Eight roles, each with a focused workspace and permissions matched to their job.")
roles = [
    ("A", "Admin", "Full system control, users, roles and settings", C["primary"]),
    ("C", "Accountant", "Fees, collections, vouchers and statements", C["success"]),
    ("R", "Receptionist", "Admissions, enquiries and student records", C["cyan"]),
    ("T", "Teacher", "Attendance, marks and class views", C["violet"]),
    ("L", "Librarian", "Catalogue, issue/return, fines and OPAC", C["warning"]),
    ("H", "Hostel & Transport", "Allocations, seating, trips and fees", C["secondary"]),
    ("S", "Student", "Own invoices, attendance, results and dues", C["primary"]),
    ("P", "Parent", "Child's progress, payments and notices via portal", C["success"]),
]
for i, (icon, title, desc, accent) in enumerate(roles):
    col, row = i % 4, i // 4
    card(s, 0.72 + col * 3.0, 1.98 + row * 1.92, 2.80, 1.72, title,
         body=desc, accent=accent, icon=icon, title_size=13.5, body_size=10.2)
box(s, 0.72, 5.96, 11.89, 0.76, C["soft_blue"], radius=0.06,
    stroke="BFDBFE", stroke_w=0.75)
rich_text(s, 1.0, 6.16, 11.3, 0.42, [
    ("Role-aware by design  ", C["navy"], True, 12),
    ("- the sidebar, pages and API permissions adapt to the signed-in user; "
     "students and parents reach self-service through the portal.", C["text"], False, 11),
], size=11)
notes(s, "Walk through the personas. The same platform serves the front office, accounts "
         "team, teachers, support staff and families - with different views and permissions.")

# ---------------------------------------------------------------------------
# Module ecosystem
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Vision & scope", "One platform, 23 connected applications",
       "Domain-driven Django apps share one database, one permission model and one API surface.")
groups = [
    ("Academics", "students · attendance · examination · bell", C["primary"]),
    ("Finance", "fees · payments · accounting · income · cas", C["success"]),
    ("People & access", "accounts · hr · portal", C["violet"]),
    ("Campus services", "library · transport · hostel · inventory · certificates", C["cyan"]),
    ("Platform", "school · notification · audit_log · backup_restore · ai_agent", C["warning"]),
    ("Insights", "reports · cross-module dashboards and exports", C["secondary"]),
]
for i, (title, apps, accent) in enumerate(groups):
    col, row = i % 3, i // 3
    x, y = 0.72 + col * 4.03, 1.98 + row * 1.90
    box(s, x, y, 3.82, 1.70, C["card"], radius=0.06, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, x, y, 3.82, 0.075, accent, radius=0.2)
    txt(s, x + 0.24, y + 0.26, 3.35, 0.34, title, size=14,
        color=C["navy_deep"], bold=True, font="Arial")
    txt(s, x + 0.24, y + 0.73, 3.35, 0.76, apps, size=10.6,
        color=C["muted"], spacing=1.16)
stat_strip(s, 0.72, 5.94, 11.89, 0.72, [
    ("23", "local apps"), ("222", "model classes"), ("116", "UI pages"),
    ("167", "custom API actions"), ("8", "user roles"),
], accent=C["primary"])
notes(s, "This is the ecosystem view. Notice that finance, academics and campus services "
         "are not separate systems - they reference the same Student and User records.")

# ---------------------------------------------------------------------------
# Section 02 - Architecture & data
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "02", "Architecture & Data",
        "A modern, layered and API-first stack",
        "React on the outside, Django REST in the middle, PostgreSQL underneath - "
        "with JWT security, Nepali date awareness and automated backups.",
        ["React 18", "Django 5", "PostgreSQL", "JWT"])
notes(s, "Section two: how the system is put together and how data is protected.")

# ---------------------------------------------------------------------------
# System architecture
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Architecture & data", "System architecture",
       "A single-origin deployment where every client talks to the same REST API.")
layers = [
    (1.94, 0.78, "CLIENT LAYER", "React + TypeScript SPA  ·  Admin / Teacher / Student / Parent portals  ·  future mobile apps", C["primary"]),
    (2.92, 0.78, "API & SECURITY LAYER", "Django REST Framework  ·  JWT auth + refresh  ·  role permissions  ·  academic-year middleware  ·  filtering & pagination", C["violet"]),
    (3.90, 0.84, "DOMAIN LAYER  ·  23 APPS", "Students  ·  Fees  ·  Payments  ·  Accounting  ·  HR  ·  Library  ·  Transport  ·  Hostel  ·  Inventory  ·  Reports  ·  AI  ·  More", C["cyan"]),
    (4.96, 0.84, "DATA & INFRASTRUCTURE", "PostgreSQL  ·  Redis / Celery  ·  private backup storage  ·  media & static files  ·  nginx + Gunicorn", C["success"]),
]
for y, h, label, detail, accent in layers:
    box(s, 0.72, y, 11.89, h, C["card"], radius=0.06, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, 0.72, y, 0.10, h, accent, radius=0.15)
    txt(s, 1.02, y + 0.13, 3.0, 0.24, label, size=9.5, color=accent,
        bold=True, caps=True)
    txt(s, 1.02, y + 0.40, 11.1, 0.36, detail, size=11.4, color=C["text"])
    if y < 4.9:
        arrow(s, 6.52, y + h + 0.03, 0.30, 0.13, color=C["secondary"], direction="down")
box(s, 0.72, 5.99, 11.89, 0.72, C["soft_amber"], radius=0.06,
    stroke="FDE68A", stroke_w=0.75)
rich_text(s, 1.0, 6.18, 11.3, 0.4, [
    ("Outputs  ", "92400E", True, 11),
    ("PDF receipts, report cards and statements  ·  Excel exports  ·  printable vouchers, "
     "salary slips and ledgers  ·  mobile-ready REST responses", "78350F", False, 10.6),
])
notes(s, "Emphasize the single origin in production: nginx serves the React build and proxies "
         "/api and /admin to Gunicorn. There is no second backend for mobile or portals.")

# ---------------------------------------------------------------------------
# Tech stack
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Architecture & data", "Technology stack",
       "Proven, widely supported tools chosen for long-term maintainability.")
stack = [
    ("Frontend", C["primary"], [
        "React 18 + TypeScript + Vite",
        "Tailwind CSS design system",
        "React Router 6 · Axios",
        "Recharts · Lucide icons",
        "xlsx · Nepali date converter",
    ]),
    ("Backend", C["violet"], [
        "Django 5 + REST Framework",
        "SimpleJWT · django-filter",
        "CORS headers · WhiteNoise",
        "Celery + django-celery-beat",
        "Gunicorn · ASGI / WSGI",
    ]),
    ("Data & infrastructure", C["success"], [
        "PostgreSQL 16",
        "Redis cache + task broker",
        "Docker Compose · nginx",
        "systemd service · TLS",
        "/health/ health check",
    ]),
    ("Documents & delivery", C["warning"], [
        "ReportLab / WeasyPrint PDF",
        "openpyxl · Excel export",
        "pg_dump / dumpdata backups",
        "REST API for mobile clients",
        "Same-origin SPA deployment",
    ]),
]
for i, (title, accent, items) in enumerate(stack):
    x = 0.72 + i * 3.0
    box(s, x, 1.98, 2.80, 4.24, C["card"], radius=0.06, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, x, 1.98, 2.80, 0.075, accent, radius=0.2)
    txt(s, x + 0.22, 2.22, 2.4, 0.36, title, size=13.5, color=C["navy_deep"],
        bold=True, font="Arial")
    bullets(s, x + 0.22, 2.78, 2.36, 3.2, items, size=10.2, gap=10,
            bullet_color=accent)
box(s, 0.72, 6.38, 11.89, 0.36, C["soft_blue"], radius=0.15)
txt(s, 0.98, 6.45, 11.4, 0.24,
    "Localized for Nepal: Asia/Kathmandu timezone, Bikram Sambat date fields, Nepali months, "
    "English + Nepali names and currency in NPR.",
    size=10.2, color=C["navy"])
notes(s, "The stack is deliberately conventional: easy to hire for, easy to host anywhere, "
         "and no lock-in to a proprietary platform.")

# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Architecture & data", "Data model: one connected graph",
       "Core entities link identity, academics, money and operations through explicit relations.")
chains = [
    ("Identity & access", "User  →  UserRole  →  Role  →  Permission", C["primary"],
     "8 roles · 28 seeded permissions · audit + login history"),
    ("Academics", "AcademicYear  →  ClassRoom  →  Section  →  Student", C["cyan"],
     "Subjects · exams · marks · grades · progress cards"),
    ("Student finance", "FeeHead  →  FeeStructure  →  Invoice  →  Payment", C["success"],
     "Items · discounts · fines · refunds · running ledger"),
    ("Accounting", "ChartOfAccount  →  Voucher  →  VoucherItem  →  Ledger", C["violet"],
     "48 seeded accounts · debit/credit · financial statements"),
]
for i, (title, chain, accent, detail) in enumerate(chains):
    col, row = i % 2, i // 2
    x, y = 0.72 + col * 6.05, 1.98 + row * 2.12
    box(s, x, y, 5.84, 1.92, C["card"], radius=0.06, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, x, y, 0.09, 1.92, accent, radius=0.15)
    txt(s, x + 0.28, y + 0.20, 5.3, 0.28, title, size=13, color=C["navy_deep"],
        bold=True, font="Arial")
    box(s, x + 0.26, y + 0.58, 5.3, 0.62, C["bg"], radius=0.06)
    txt(s, x + 0.38, y + 0.72, 5.06, 0.36, chain, size=10.2, color=accent,
        bold=True)
    txt(s, x + 0.28, y + 1.36, 5.3, 0.34, detail, size=10, color=C["muted"])
stat_strip(s, 0.72, 6.18, 11.89, 0.52, [
    ("221", "model classes"), ("Unique", "constraints"), ("PROTECT", "on invoice years"),
    ("Decimal(15,2)", "money precision"), ("Auto-IDs", "INV / PAY / VCH"),
], accent=C["primary"])
notes(s, "The important design decision: an Invoice belongs to a Student and an AcademicYear, "
         "and a Payment allocates to invoice items. That gives a complete audit trail from "
         "fee head to cash in hand.")

# ---------------------------------------------------------------------------
# Security and RBAC
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Architecture & data", "Security, access and auditability",
       "Authentication is JWT-based; authorization is enforced by roles and permissions on every API.")
box(s, 0.72, 1.98, 5.78, 4.72, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 1.0, 2.20, 5.2, 0.32, "Access control", size=15, color=C["navy_deep"],
    bold=True, font="Arial")
bullets(s, 1.0, 2.70, 5.2, 3.7, [
    ("8 roles  ", "Admin, Accountant, Teacher, Staff, Student, Parent, Librarian, Receptionist"),
    ("28 permissions  ", "module.action codenames checked from User → Role → Permission"),
    ("3 seeded roles  ", "Admin (all), Accountant (finance/reports), Teacher (view-only)"),
    ("JWT  ", "12-hour access, 7-day refresh, rotation and blacklist enabled"),
    ("Protected routes  ", "frontend redirects unauthenticated users to /login"),
], size=11.2, gap=10)

box(s, 6.82, 1.98, 5.79, 4.72, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 7.10, 2.20, 5.2, 0.32, "Audit & hardening", size=15, color=C["navy_deep"],
    bold=True, font="Arial")
bullets(s, 7.10, 2.70, 5.15, 3.7, [
    ("AuditLog  ", "CREATE, UPDATE, POST, APPROVE, PRINT, EXPORT, BACKUP, RESTORE and more"),
    ("LoginHistory  ", "IP, user agent and token session recorded on sign-in"),
    ("Rate limiting  ", "AI request middleware protects external provider costs"),
    ("Production checks  ", "secret key, wildcard hosts and DB password validated at startup"),
    ("Private dumps  ", "backups live outside the public media directory"),
], size=11.2, gap=10, bullet_color=C["success"])
notes(s, "Call out that audit logging covers financially sensitive actions, not just login. "
         "Backups are deliberately kept out of /media so they cannot be downloaded publicly.")

# ---------------------------------------------------------------------------
# Section 03 - Core school modules
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "03", "Core School Modules",
        "From first enquiry to final promotion",
        "A student's entire academic journey is tracked in one continuous record - "
        "with admissions, attendance, exams and results connected to fees.",
        ["Admission", "Attendance", "Examination", "Promotion"])
notes(s, "Section three follows a student through the academic lifecycle.")

# ---------------------------------------------------------------------------
# Student lifecycle
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Core school modules", "The student lifecycle",
       "Every stage writes back to the same student record, so nothing has to be re-entered.")
flow(s, 0.72, 2.06, 11.89, 1.92, [
    ("Enquiry / admission", "Application number, guardian details, documents and status: pending → accepted"),
    ("Student record", "Admission no, roll, symbol no, EMIS, BS date of birth, address and family"),
    ("Class & section", "Academic year, classroom, section, subjects, routine and time slots"),
    ("Daily learning", "Attendance, leave requests, holidays, marks entry and grades"),
    ("Progress & exit", "Progress card with GPA and rank, promotion, scholarship, TC and history"),
], accent=C["primary"], size=11.4)
box(s, 0.72, 4.30, 5.78, 2.26, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 1.0, 4.52, 5.2, 0.30, "Admission pipeline", size=14,
    color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 1.0, 4.96, 5.2, 1.4, [
    "Application with auto number, target class and previous school",
    "Statuses: pending, reviewing, accepted, rejected, waitlisted",
    "Search and filter by application number, name, class and gender",
], size=10.8, gap=8)
box(s, 6.82, 4.30, 5.79, 2.26, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 7.10, 4.52, 5.2, 0.30, "History you can audit", size=14,
    color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 7.10, 4.96, 5.2, 1.4, [
    "Events: admission, promotion, class/section change, fee change, TC",
    "Also conduct, achievement, incident, scholarship and other notes",
    "Promotion outcomes: promoted, repeated, demoted, graduated, transferred",
], size=10.8, gap=8, bullet_color=C["success"])
notes(s, "The student is the spine of the system. Admissions create the record; "
         "every later action is timestamped in student history.")

# ---------------------------------------------------------------------------
# Academic operations
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Core school modules", "Academics, attendance and examinations",
       "Structured setup, daily tracking and result generation - all in the same academic year context.")
cards = [
    ("Academic setup", C["primary"], [
        "Academic years with exactly one current year",
        "Classes, sections, subjects and teacher assignments",
        "Fiscal year, holidays, working days and time slots",
        "Routines unique per class / section / day / slot",
    ]),
    ("Attendance & leave", C["cyan"], [
        "One record per student or teacher per date",
        "Present, absent, late, holiday, leave and half-day",
        "Check-in / check-out with BS dates",
        "Leave requests: pending → approved / rejected",
    ]),
    ("Examinations", C["violet"], [
        "Exam types, exams, subjects and grade boundaries",
        "Theory + practical marks with bulk entry",
        "Atomic bulk_create and generated progress cards",
        "Totals, percentage, GPA, grade and class rank",
    ]),
    ("Year & session logic", C["success"], [
        "AcademicYearMiddleware scopes data automatically",
        "Session fallback for transport and hostel records",
        "Nepali month names and Bikram Sambat dates",
        "Promotion wizard and report-card designer",
    ]),
]
for i, (title, accent, items) in enumerate(cards):
    col, row = i % 2, i // 2
    card(s, 0.72 + col * 6.05, 1.98 + row * 2.22, 5.84, 2.04, title,
         items=items, accent=accent, body_size=10.4)
box(s, 0.72, 6.50, 11.89, 0.32, C["soft_green"], radius=0.14)
txt(s, 0.98, 6.56, 11.4, 0.22,
    "Result workflow:  exam  →  bulk marks  →  grade mapping  →  progress card  →  rank  →  report card / certificate",
    size=10, color="065F46", bold=True)
notes(s, "Progress cards are generated server-side from marks and grade slabs; rank is "
         "computed across active students in the exam and class.")

# ---------------------------------------------------------------------------
# Student 360-degree view
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Core school modules", "A true 360° student record",
       "The create/edit experience groups 50+ fields into five guided tabs.")
tabs = ["Personal Info", "Family & Guardian", "Academic", "Address", "Documents & Settings"]
for i, tab in enumerate(tabs):
    x = 0.72 + i * 2.41
    box(s, x, 2.02, 2.22, 0.44, C["soft_blue"] if i == 0 else C["bg"],
        radius=0.12, stroke="BFDBFE" if i == 0 else C["border"], stroke_w=0.75)
    txt(s, x + 0.06, 2.10, 2.10, 0.26, f"{i+1}. {tab}", size=9.7,
        color=C["primary"] if i == 0 else C["muted"], bold=True,
        align=PP_ALIGN.CENTER)
box(s, 0.72, 2.67, 5.78, 3.90, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 1.0, 2.90, 5.2, 0.30, "What is captured", size=14.5,
    color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 1.0, 3.34, 5.2, 3.0, [
    "Identity: admission / roll / symbol / EMIS numbers",
    "Nepali and English names, gender, DOB (AD + BS), blood group",
    "Guardians, parents, relation group, annual income and caste",
    "Province–district–municipality–ward address",
    "Photo, documents, medical record and scholarship flags",
], size=11, gap=9)
box(s, 6.82, 2.67, 5.79, 3.90, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 7.10, 2.90, 5.2, 0.30, "What it unlocks", size=14.5,
    color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 7.10, 3.34, 5.2, 3.0, [
    "One profile for invoices, receipts, dues and ledger",
    "Attendance and exam history in the same timeline",
    "Promotion and class-change history with outcomes",
    "Facilities, transport seat and hostel bed allocation",
    "Parent / student self-service through the portal API",
], size=11, gap=9, bullet_color=C["success"])
txt(s, 0.74, 6.68, 11.8, 0.24,
    "50+ student fields   ·   5 form tabs   ·   10 history event types   ·   6 promotion outcomes",
    size=10, color=C["violet"], bold=True)
notes(s, "The five-tab form is a good demo stop: it shows how much detail the system "
         "holds without overwhelming the user at once.")

# ---------------------------------------------------------------------------
# Section 04 - Finance & operations
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "04", "Finance & Operations",
        "Money, people and campus services in one ledger",
        "Fees flow into invoices, invoices into payments, payments into accounting - "
        "with payroll, library, transport and hostel sharing the same records.",
        ["Fees", "Accounting", "Payroll", "Campus"])
notes(s, "Section four is the operational heart of the product: fee collection and "
         "everything that touches money or campus resources.")

# ---------------------------------------------------------------------------
# Fee lifecycle
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Finance & operations", "Fee configuration to final settlement",
       "Class-wise setup, bulk invoice generation and a running student ledger.")
flow(s, 0.72, 2.02, 11.89, 1.84, [
    ("Fee heads", "Monthly, one-time, exam, transport, lab, library and late-fee conditions"),
    ("Fee structure", "Amount per class + head + academic year; bulk upsert across all heads"),
    ("Student setup", "Per-student rate, discount %, scholarship and fine overrides"),
    ("Invoices", "Bulk generate for selected students and Nepali months; INV- numbering"),
    ("Settlement", "Payments, refunds, carry-forward dues and a running ledger"),
], accent=C["success"], size=11.2)
box(s, 0.72, 4.16, 11.89, 1.30, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
txt(s, 1.0, 4.36, 3.0, 0.28, "Invoice math", size=13,
    color=C["navy_deep"], bold=True, font="Arial")
formula = [
    ("total", "sum of invoice items", C["primary"]),
    ("grand total", "total − discount + fine + VAT", C["violet"]),
    ("balance", "grand total − paid + previous due", C["success"]),
]
for i, (label, value, accent) in enumerate(formula):
    x = 4.02 + i * 2.82
    box(s, x, 4.32, 2.60, 0.94, C["bg"], radius=0.08)
    txt(s, x + 0.16, 4.44, 2.3, 0.24, label.upper(), size=9, color=accent,
        bold=True, caps=True)
    txt(s, x + 0.16, 4.74, 2.3, 0.32, value, size=10.4, color=C["text"])
box(s, 0.72, 5.70, 5.78, 0.98, C["soft_green"], radius=0.07,
    stroke="A7F3D0", stroke_w=0.75)
txt(s, 0.98, 5.86, 5.3, 0.64,
    "Automatic statuses: unpaid, partial, paid and overdue - updated when payments "
    "or refunds are recorded.", size=10.5, color="065F46")
box(s, 6.82, 5.70, 5.79, 0.98, C["soft_blue"], radius=0.07,
    stroke="BFDBFE", stroke_w=0.75)
txt(s, 7.08, 5.86, 5.3, 0.64,
    "Ledger entry types: invoice, payment, refund, discount, fine, advance and opening balance "
    "with running balance.", size=10.5, color=C["navy"])
notes(s, "The formula slide is useful for stakeholders: it explains exactly how a "
         "student's due amount is calculated and why previous dues carry forward.")

# ---------------------------------------------------------------------------
# Payments and receipts
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Finance & operations", "Collection, receipts and refunds",
       "Every payment is linked to invoices, printed as a receipt and reflected in the ledger.")
channels = ["Cash", "Bank", "eSewa", "Khalti", "Online gateway"]
for i, ch in enumerate(channels):
    chip(s, 0.72 + i * 2.42, 1.98, 2.18, 0.42, ch,
         bg=C["soft_blue"] if i < 4 else C["soft_violet"],
         fg=C["primary"] if i < 4 else C["violet"], size=11)
card(s, 0.72, 2.66, 3.82, 3.34, "Record a payment", accent=C["primary"],
     items=[
         "Choose student, invoice and payment mode",
         "Partial, bulk and advance payment flows",
         "PAY- numbered records with idempotency keys",
         "Online gateway configuration + transactions",
         "Oldest dues and advances settled in order; ledger updates",
     ], body_size=10.6)
card(s, 4.75, 2.66, 3.82, 3.34, "Print & reprint receipts", accent=C["success"],
     items=[
         "Authoritative PDF snapshot of each payment",
         "Numbered receipt with school letterhead",
         "Reprint and cancel / reverse workflows",
         "Printable report lists for accounts staff",
         "Audit entries for print and cancellation",
     ], body_size=10.6)
card(s, 8.78, 2.66, 3.83, 3.34, "Adjustments", accent=C["warning"],
     items=[
         "Refunds added directly to an invoice",
         "Debit notes and credit notes with items",
         "Discounts by percentage or fixed amount",
         "Fines: daily, weekly, monthly or fixed",
         "Ledger keeps every adjustment visible",
     ], body_size=10.6)
stat_strip(s, 0.72, 6.20, 11.89, 0.58, [
    ("76", "invoices in live data"), ("90", "vouchers"),
    ("4", "payment channels + gateway"), ("PDF", "receipt format"),
], accent=C["success"])
notes(s, "Receipt printing was one of the earliest requirements and remains one of the "
         "most used workflows. Live data shows dozens of real invoices and vouchers.")

# ---------------------------------------------------------------------------
# Accounting
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Finance & operations", "Double-entry accounting built in",
       "Chart of accounts, vouchers and ledgers power real financial statements.")
chain = [
    ("Chart of accounts", "Group / leaf, 5 account types", C["primary"]),
    ("Voucher", "Receipt · Payment · Journal · Contra · Debit / Credit Note", C["violet"]),
    ("Voucher items", "Debit / credit lines, optional student link", C["cyan"]),
    ("Ledger", "Posted entries, running balances by year", C["success"]),
]
for i, (title, detail, accent) in enumerate(chain):
    x = 0.72 + i * 3.03
    box(s, x, 2.02, 2.78, 1.48, C["card"], radius=0.07, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, x, 2.02, 2.78, 0.075, accent, radius=0.2)
    txt(s, x + 0.18, 2.26, 2.42, 0.34, title, size=12, color=C["navy_deep"],
        bold=True, font="Arial")
    txt(s, x + 0.18, 2.70, 2.42, 0.64, detail, size=9.8, color=C["muted"])
    if i < 3:
        arrow(s, x + 2.82, 2.66, 0.19, 0.18, color=C["secondary"])
table(s, 0.72, 3.80, 7.35, 2.74,
      ["Report", "What it answers", "Endpoint"],
      [
          ["Trial balance", "Do debits equal credits?", "/api/accounting/reports/trial-balance/"],
          ["Income statement", "Profit or loss for the year?", "/api/accounting/reports/income-statement/"],
          ["Balance sheet", "What do we own and owe?", "/api/accounting/reports/balance-sheet/"],
          ["Ledger & bank book", "Account activity and reconciliation", "/api/accounting/ledger-reports/"],
      ], widths=[2.0, 3.0, 4.4], body_size=9.3, head_size=9.6,
      row_h=[0.45, 0.57, 0.57, 0.57, 0.57])
card(s, 8.32, 3.80, 4.29, 2.74, "Controls that matter", accent=C["success"],
     items=[
         "Only posted vouchers affect reports",
         "Voucher numbers: VCH-000001+",
         "Bank reconciliation shows book vs bank difference",
         "48 seeded chart-of-account records",
         "116 account rows in verified live data",
     ], body_size=10.2)
notes(s, "Accounting is not a separate spreadsheet: vouchers can reference students, so "
         "fee income and ledger reports reconcile with collections. Double-entry rules, "
         "row-locked DocumentSequence numbering and recomputed ledger balances protect "
         "the integrity of posted records.")

# ---------------------------------------------------------------------------
# Payroll and HR (with real UI screenshot)
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Finance & operations", "HR and payroll",
       "Employee records, salary structures and monthly payslips - with a working UI.")
card(s, 0.72, 1.98, 5.92, 1.44, "People", accent=C["primary"],
     body="Departments, designations and employee profiles with personal, work, finance and "
          "document sections. Leave types and employee leave requests are tracked end to end.",
     body_size=10.5)
card(s, 0.72, 3.56, 5.92, 1.44, "Salary structure", accent=C["violet"],
     body="Basic pay plus HRA, DA, transport, medical and education allowances; bonus %, PF 10%, "
          "SSF, CIT and tax. Gross and net are calculated automatically.",
     body_size=10.5)
card(s, 0.72, 5.14, 5.92, 1.44, "Payslips", accent=C["success"],
     body="PAYSLIP- numbered slips by Nepali month, with Draft / Generated / Paid / Cancelled "
          "statuses, bulk payroll runs, salary register and reports.",
     body_size=10.5)
box(s, 6.86, 1.98, 5.75, 4.60, C["card"], radius=0.05, stroke=C["border"],
    stroke_w=0.75, shdw=True)
screenshot(s, "07-payroll-register.jpeg", 7.04, 2.16, 5.39,
           "Payroll register  ·  live screen",
           "Payslip batches, payment status and printable salary register.")
notes(s, "This is an actual screenshot from the running application, not a mock-up. "
         "Live data contains 160 payslips across the salary register.")

# ---------------------------------------------------------------------------
# Library, transport and hostel
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Finance & operations", "Library, transport and hostel",
       "Campus services are managed with the same student and staff identities.")
card(s, 0.72, 1.98, 3.82, 4.62, "Library", accent=C["violet"],
     items=[
         "26 library models: books, copies, members, authors, publishers",
         "Acquisition, donation, cataloguing and stock verification",
         "Issue / return, reservations, overdues, lost & damaged",
         "Fines, member cards, visits and OPAC search",
         "20+ dedicated library pages and dashboard",
         "Live catalogue includes authors, subjects and locations",
     ], body_size=10.6)
card(s, 4.75, 1.98, 3.82, 4.62, "Transport", accent=C["cyan"],
     items=[
         "Vehicles, drivers, routes, stops and trips",
         "Fuel logs with computed totals and expiry tracking",
         "Student allocations by route, stop and academic year",
         "Session fallback finds data in the correct session",
         "Live data: 5 routes, 4 fare bands, 27 fares",
         "25 trips · 16 allocated seats · 6 fuel logs",
     ], body_size=10.6)
card(s, 8.78, 1.98, 3.83, 4.62, "Hostel", accent=C["success"],
     items=[
         "Buildings, rooms, beds and student allocations",
         "Room types, rent/deposit and vacant-bed filtering",
         "Food menu and daily hostel attendance",
         "Occupancy dashboard with progress indicators",
         "Live data: 2 buildings · 7 rooms · 30 beds",
         "10 beds allocated, 20 free (33% occupancy)",
     ], body_size=10.6)
notes(s, "Campus services were added after the core billing system. The transport and "
         "hostel fix notes document real session-scoping issues found in live data and how "
         "they were resolved.")

# ---------------------------------------------------------------------------
# Inventory and campus services
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Finance & operations", "Inventory and shared services",
       "Supporting operations that would otherwise live in separate tools.")
services = [
    ("Inventory", C["warning"], [
        "Categories, suppliers and SKU-coded products",
        "Purchase, issue, return, adjustment and transfer",
        "Current stock vs minimum stock alerts",
        "Asset depreciation tracking",
    ]),
    ("Facilities & certificates", C["primary"], [
        "Student facilities setup and allocation cards",
        "ID card designer for students and staff",
        "Certificate templates with issue / cancel workflow",
        "Signature setup for official documents",
    ]),
    ("Income & donations", C["success"], [
        "Other income, donations and CAS records",
        "Donor type, organisation and sponsor tracking",
        "Expense categories with receipt uploads",
        "Income and expense reports by category",
    ]),
    ("AI, bell & notices", C["violet"], [
        "AI chat with 24 live-data tools and approval flow",
        "Digital bell schedule, devices and display screen",
        "In-app notices, SMS / email logs and templates",
        "Rate-limited AI requests; provider audit log",
    ]),
]
for i, (title, accent, items) in enumerate(services):
    col, row = i % 2, i // 2
    card(s, 0.72 + col * 6.05, 1.98 + row * 2.22, 5.84, 2.04, title,
         items=items, accent=accent, body_size=10.4)
notes(s, "These modules show the platform's breadth. Some are still lighter than the "
         "core fee/accounting flows; the status slide later calls out those gaps openly.")

# ---------------------------------------------------------------------------
# Section 05 - Delivery & roadmap
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "05", "Delivery & Roadmap",
        "Reports, deployment and what comes next",
        "The system is deployed and running with real data. We close with how it is measured, "
        "how it ships and where we invest next.",
        ["Reports", "Deployment", "Status", "Roadmap"])
notes(s, "Final section: operational visibility, delivery model, honest status and roadmap.")

# ---------------------------------------------------------------------------
# Reports and analytics
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Delivery & roadmap", "Reporting turns transactions into decisions",
       "Dashboards and statements aggregate live invoice, payment, attendance and accounting data.")
card(s, 0.72, 1.98, 5.78, 2.18, "Dashboard at a glance", accent=C["primary"],
     items=[
         "Active students, attendance % and today's collection",
         "Monthly collection, outstanding dues, cash / bank balance",
         "Employee and teacher counts, birthdays, latest payments",
         "Month-wise income vs expense trend chart",
     ], body_size=10.6)
card(s, 0.72, 4.30, 5.78, 2.34, "Finance & operations reports", accent=C["success"],
     items=[
         "Outstanding dues and collection by class, status and fee head",
         "Daily, class-wise and yearly collection summaries",
         "Fee head, discount, fine, income and expense reports",
         "Ledger, cash book, bank book, voucher and salary reports",
     ], body_size=10.6)
table(s, 6.82, 1.98, 5.79, 3.12,
      ["Report API", "Key output"],
      [
          ["/api/reports/dashboard/", "KPIs, trends, recent activity"],
          ["/api/reports/outstanding/", "Net dues per student"],
          ["/api/reports/collection/", "Totals by status / class / head"],
          ["Accounting report APIs", "Trial balance, P&L, balance sheet"],
          ["Portal APIs", "Student / parent progress and dues"],
      ], widths=[3.2, 3.0], body_size=9.5, head_size=9.8,
      row_h=[0.46, 0.53, 0.53, 0.53, 0.53, 0.54])
box(s, 6.82, 5.28, 5.79, 1.36, C["soft_blue"], radius=0.06,
    stroke="BFDBFE", stroke_w=0.75)
txt(s, 7.08, 5.46, 5.3, 0.28, "Printing & export", size=12.5,
    color=C["navy"], bold=True)
txt(s, 7.08, 5.80, 5.3, 0.66,
    "Five print pages were wired to real print handlers: invoices, vouchers, salary slips, "
    "ledger and payment reports. Excel export and PDF utilities are built in.",
    size=10.2, color=C["text"])
notes(s, "Reports were recently audited against live data: 76 invoices, 90 vouchers, "
         "160 payslips and 22 ledger rows are printable from the UI.")

# ---------------------------------------------------------------------------
# API and mobile readiness
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Delivery & roadmap", "An API-first product",
       "The same authenticated REST API powers the web app, portals and future mobile clients.")
api_groups = [
    ("Auth & access", "/api/auth/ · /api/portal/"),
    ("Academics", "/api/students/ · /api/attendance/ · /api/examination/ · /api/school/"),
    ("Finance", "/api/fees/ · /api/payments/ · /api/accounting/ · /api/income/ · /api/cas/"),
    ("People", "/api/hr/ · /api/portal/ · /api/certificates/"),
    ("Campus", "/api/library/ · /api/transport/ · /api/hostel/ · /api/inventory/"),
    ("Platform", "/api/reports/ · /api/audit/ · /api/backup/ · /api/ai/ · /api/bell/"),
]
for i, (title, endpoints) in enumerate(api_groups):
    col, row = i % 2, i // 2
    x, y = 0.72 + col * 6.05, 1.98 + row * 1.34
    box(s, x, y, 5.84, 1.16, C["card"], radius=0.06, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, x, y, 0.08, 1.16, C["primary"] if col == 0 else C["violet"], radius=0.15)
    txt(s, x + 0.26, y + 0.14, 5.3, 0.26, title, size=11.6,
        color=C["navy_deep"], bold=True)
    txt(s, x + 0.26, y + 0.50, 5.3, 0.48, endpoints, size=9.4,
        color=C["muted"])
box(s, 0.72, 6.14, 5.78, 0.60, C["soft_green"], radius=0.08,
    stroke="A7F3D0", stroke_w=0.75)
txt(s, 0.96, 6.28, 5.3, 0.32,
    "Ready: JWT, pagination, filtering, portal APIs for students / parents / teachers.",
    size=10, color="065F46")
box(s, 6.82, 6.14, 5.79, 0.60, C["soft_amber"], radius=0.08,
    stroke="FDE68A", stroke_w=0.75)
txt(s, 7.06, 6.28, 5.3, 0.32,
    "Next: push notifications, offline sync and a dedicated mobile SDK / app.",
    size=10, color="92400E")
notes(s, "The backend registers 202 router endpoints plus 120 explicit paths and 167 custom "
         "DRF actions. No separate mobile backend is required: portal endpoints are the "
         "self-service surface, and a native app can store tokens in Keychain / Keystore.")

# ---------------------------------------------------------------------------
# Deployment and operations
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Delivery & roadmap", "From laptop to production VPS",
       "Three supported paths, all using the same code and the same PostgreSQL schema.")
card(s, 0.72, 1.98, 3.82, 3.88, "macOS / local", accent=C["primary"],
     items=[
         "Double-click Start SchoolSoftware.command",
         "Uses bundled venv_mac and node_modules",
         "Postgres started with Homebrew",
         "Backend :8000 · Frontend :3001",
         "Logs: backend_mac.log / frontend_mac.log",
         "Opens /login?fresh=1 automatically",
     ], body_size=10.4)
card(s, 4.75, 1.98, 3.82, 3.88, "Docker Compose", accent=C["cyan"],
     items=[
         "Services: db, redis, backend, web",
         "Gunicorn workers (default 4)",
         "Wait-for-DB, migrate, collectstatic",
         "Persistent pgdata / media / backup volumes",
         "Health check on /health/",
         "Single public port 80 via nginx",
     ], body_size=10.4)
card(s, 8.78, 1.98, 3.83, 3.88, "VPS / production", accent=C["success"],
     items=[
         "setup_server.sh builds the environment",
         "systemd service + secure nginx site",
         "TLS / certbot, security headers",
         "Strict hosts, CORS and CSRF origins",
         "deploy.sh for updates, verify.sh for checks",
         "Daily backup cron at 02:15, 30-day retention",
     ], body_size=10.4)
box(s, 0.72, 6.06, 11.89, 0.66, C["soft_blue"], radius=0.08,
    stroke="BFDBFE", stroke_w=0.75)
txt(s, 0.98, 6.20, 11.4, 0.4,
    "Backups: manual “Backup Now”, automatic beacon on tab close (10-minute cooldown), "
    "scheduled pg_dump / dumpdata, and restore from Settings → Backup.",
    size=10.4, color=C["navy"])
notes(s, "The Mac start script is offline-first. Production uses a single origin so the "
         "SPA, API and admin all work behind one domain and one TLS certificate.")

# ---------------------------------------------------------------------------
# Status: shipped vs open
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Delivery & roadmap", "Honest status: what works and what is next",
       "Designed as an architecture blueprint, built as a working system, still evolving in depth.")
box(s, 0.72, 1.98, 5.84, 4.72, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
box(s, 0.72, 1.98, 5.84, 0.09, C["success"], radius=0.2)
txt(s, 1.0, 2.20, 5.3, 0.32, "Working today", size=15,
    color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 1.0, 2.68, 5.3, 3.8, [
    "23 apps · 222 models · 202 routes · 167 custom actions · 116 UI pages",
    "JWT + 8 roles + permissions + audit and login history",
    "Fee → invoice → payment → receipt → ledger → statements",
    "Attendance, marks, progress cards, promotion wizard",
    "HR, payroll, library, transport, hostel and inventory",
    "PDF printing, Excel export, backup / restore, health check",
    "Deployed with Docker / nginx / systemd and real data",
], size=10.8, gap=8, bullet_color=C["success"])

box(s, 6.82, 1.98, 5.79, 4.72, C["card"], radius=0.06, stroke=C["border"],
    stroke_w=0.75, shdw=True)
box(s, 6.82, 1.98, 5.79, 0.09, C["warning"], radius=0.2)
txt(s, 7.10, 2.20, 5.2, 0.32, "Open gaps", size=15,
    color=C["navy_deep"], bold=True, font="Arial")
bullets(s, 7.10, 2.68, 5.2, 3.8, [
    "0 automated tests across backend / frontend / E2E",
    "Docs describe Django 4, 19 apps and port 3000; code uses 5, 23 and 3001",
    "Some option labels and API paths differ between UI and backend",
    "Library return action and a few print / filter details need follow-up",
    "Mobile push, offline sync and SDK are not implemented",
    "SMS / email sending and provider-level payment settlement are not wired",
    "Some module pages are lighter than the core finance flows",
], size=10.8, gap=8, bullet_color=C["warning"])
notes(s, "This slide builds credibility. The platform is real and deployed, but we do not "
         "claim everything in the 5,000-page blueprint is complete. Tests are the top gap.")

# ---------------------------------------------------------------------------
# Roadmap
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Delivery & roadmap", "Where we go from here",
       "Priorities are ordered by risk reduction first, then reach and intelligence.")
roadmap = [
    ("Now", "Quality & hardening", C["primary"],
     "Automated tests, CI pipeline, fix known UI/API option mismatches, "
     "documentation aligned to current code"),
    ("Next", "Reach & convenience", C["cyan"],
     "Native mobile app with secure token storage, push notifications, "
     "offline-friendly collections and richer filters"),
    ("Then", "Deeper insights", C["violet"],
     "Scheduled and custom reports, comparative year-on-year analytics, "
     "in-page print previews and AI-assisted summaries"),
    ("Later", "Scale & multi-campus", C["success"],
     "Read replicas, connection pooling, CDN, branch-level isolation, "
     "barcode / QR tools and broader automation"),
]
for i, (phase, title, accent, detail) in enumerate(roadmap):
    y = 1.98 + i * 1.18
    box(s, 0.72, y, 11.89, 1.02, C["card"], radius=0.07, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(s, 0.72, y, 1.38, 1.02, accent, radius=0.09)
    txt(s, 0.86, y + 0.33, 1.1, 0.34, phase.upper(), size=11, color=C["white"],
        bold=True, align=PP_ALIGN.CENTER)
    txt(s, 2.32, y + 0.14, 3.2, 0.32, title, size=13, color=C["navy_deep"],
        bold=True, font="Arial")
    txt(s, 2.32, y + 0.52, 9.9, 0.38, detail, size=10.4, color=C["muted"])
notes(s, "Sequence matters: tests and consistency first, then mobile reach, then smart "
         "reporting and scale.")

# ---------------------------------------------------------------------------
# Section 06 - Complete feature & role reference
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "06", "Feature & Role Reference",
        "Every feature. Every user. Clearly mapped.",
        "A practical reference of what the system can do - and which role is allowed to "
        "create, approve, view or manage each part of it.",
        ["23 apps", "167 actions", "8 roles", "Permissions"])
notes(s, "This final reference section is deliberately detailed: it answers 'is this "
         "feature included?' and 'who can use it?' without ambiguity.")

# ---------------------------------------------------------------------------
# Feature map 1 - academics
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Complete feature map  /  1 of 4",
       "Admissions, students, academics, attendance, examinations and promotion.")
features = [
    ("Admission & enquiry", C["primary"], [
        "Application with auto number and status workflow",
        "Target class, previous school and guardian details",
        "Pending → reviewing → accepted / rejected / waitlisted",
        "Search, filter and Django admin management",
    ]),
    ("Student master", C["violet"], [
        "50+ fields: identity, family, address, documents",
        "Nepali + English names and AD / BS dates",
        "Guardians, medical record and scholarship flags",
        "Excel import with template, aliases and validation",
    ]),
    ("Academic setup", C["cyan"], [
        "Academic years, classes, sections and branches",
        "Faculties, levels, programs and student batches",
        "Groups, subtypes, castes, hobbies and guardian types",
        "Time slots, routines, holidays and working days",
    ]),
    ("Attendance & leave", C["success"], [
        "Student / teacher attendance with check-in and out",
        "Present, absent, late, holiday, leave and half-day",
        "Bulk save, summaries and per-date uniqueness",
        "Leave requests with approval and document upload",
    ]),
    ("Examination & CAS", C["warning"], [
        "Exam types, exams, subjects, grades and divisions",
        "Theory + practical marks; Excel import and bulk entry",
        "Exam / class routines, seats and placements",
        "CAS rubrics, batches, approval and remedials",
    ]),
    ("Progress & promotion", C["secondary"], [
        "Progress cards with GPA, grade and class rank",
        "Marks ledger and academic report generation",
        "Promotion wizard with preview and start-new-year",
        "Student history, TC and learning evaluations",
    ]),
]
for i, (title, accent, items) in enumerate(features):
    col, row = i % 3, i // 3
    card(s, 0.72 + col * 4.03, 1.98 + row * 2.30, 3.82, 2.10, title,
         items=items, accent=accent, body_size=9.8)
notes(s, "The academic half of the feature map. Note that many of these capabilities "
         "have both an API and a dedicated UI page.")

# ---------------------------------------------------------------------------
# Feature map 2 - finance
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Complete feature map  /  2 of 4",
       "Fee setup, invoicing, collections, receipts, adjustments, income and accounting.")
features = [
    ("Fee configuration", C["primary"], [
        "Fee categories, heads and collection-month rules",
        "Class-wise structures with bulk upsert",
        "Per-student rates, discounts, fines and scholarships",
        "Fee-bearing facilities with approve / reject workflow",
    ]),
    ("Invoices", C["violet"], [
        "Bulk invoice generation for selected students",
        "INV- numbering, PDF output and recalculation",
        "Waive fine, stats, bill preview and monthly register",
        "Student outstanding and full ledger views",
    ]),
    ("Payments & receipts", C["success"], [
        "Cash, bank, eSewa, Khalti and gateway records",
        "Record, bulk record, reverse and hide actions",
        "Numbered PDF receipts with reprint / cancel",
        "Idempotency keys and today / bulk collection views",
    ]),
    ("Adjustments & dues", C["warning"], [
        "Advance payments and usages",
        "Refunds, debit notes and credit notes",
        "Carry-forward dues across academic years",
        "Student ledger with running debit / credit balance",
    ]),
    ("Income & donations", C["cyan"], [
        "Income categories, transactions and attachments",
        "Donor, sponsor, government and tenant sources",
        "Approve → post → cancel / reverse workflow",
        "Cheque tracking, receipts and journal entries",
    ]),
    ("Accounting", C["secondary"], [
        "Hierarchical chart of accounts and 6 voucher types",
        "Double-entry validation before posting",
        "Bank accounts and reconciliation with difference",
        "Trial balance, cash / bank book, P&L and balance sheet",
    ]),
]
for i, (title, accent, items) in enumerate(features):
    col, row = i % 3, i // 3
    card(s, 0.72 + col * 4.03, 1.98 + row * 2.30, 3.82, 2.10, title,
         items=items, accent=accent, body_size=9.8)
notes(s, "The finance half. Every money movement ends in a ledger entry and, where "
         "appropriate, an accounting voucher.")

# ---------------------------------------------------------------------------
# Feature map 3 - people & operations
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Complete feature map  /  3 of 4",
       "HR, payroll, library, transport, hostel, inventory and asset tracking.")
features = [
    ("HR  ·  36 models", C["primary"], [
        "Departments, designations, staff types and shifts",
        "Employees, contracts, documents and trainings",
        "Performance, transfers, exits and clearances",
        "Assets, asset assignments and leave balances",
    ]),
    ("Payroll engine", C["violet"], [
        "Salary structures, allowances and deductions",
        "Attendance rules, late slabs and half-day logic",
        "Payslip preview, generate, correct and bulk pay",
        "Salary register, ledger and outstanding reports",
    ]),
    ("Library  ·  26 models", C["success"], [
        "Books, copies, members and membership rules",
        "Issue, renew, return, overdue and fines",
        "Reservations, lost / damaged and settlements",
        "Acquisitions, donations, stock verification and OPAC",
    ]),
    ("Transport", C["cyan"], [
        "Vehicles, drivers, routes, stops and trips",
        "Allocations by route, stop and academic year",
        "Fare slabs, fee setup grid and fare preview",
        "Fuel logs, expenses and session-aware data",
    ]),
    ("Hostel", C["warning"], [
        "Buildings, rooms, beds and student allocations",
        "Vacant-bed filtering and occupancy dashboard",
        "Food menu and daily hostel attendance",
        "Fee components with monthly / yearly frequency",
    ]),
    ("Inventory & assets", C["secondary"], [
        "Categories, suppliers and SKU-coded products",
        "Purchases, stock movements and adjustments",
        "Minimum-stock alerts and asset depreciation",
        "Supplier records linked to procurement",
    ]),
]
for i, (title, accent, items) in enumerate(features):
    col, row = i % 3, i // 3
    card(s, 0.72 + col * 4.03, 1.98 + row * 2.30, 3.82, 2.10, title,
         items=items, accent=accent, body_size=9.8)
notes(s, "HR and library are the two largest domains by model count. Transport and hostel "
         "fees are generated from real allocations, not manually entered amounts.")

# ---------------------------------------------------------------------------
# Feature map 4 - platform & experience
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Complete feature map  /  4 of 4",
       "School configuration, self-service portals, reporting, security, backups and AI.")
features = [
    ("School setup", C["primary"], [
        "School profile, logo, signatures and print header",
        "Receipt / invoice numbering formats and tax details",
        "Fiscal years, sessions, routines and branches",
        "Quick actions and working-day configuration",
    ]),
    ("Self-service portals", C["violet"], [
        "Student: invoices, payments, attendance, results",
        "Parent: child dashboard, progress and dues",
        "Teacher: dashboard, students and payslips",
        "Staff and receptionist dashboards",
    ]),
    ("Reports & printing", C["success"], [
        "Dashboard, outstanding, collection and yearly reports",
        "Class-wise, fee-head, discount and fine reports",
        "Income, expense, voucher, salary and ledger reports",
        "PDF receipts and 5 wired print pages + Excel export",
    ]),
    ("Security & audit", C["warning"], [
        "JWT, roles, permissions and session tracking",
        "AuditLog, LoginHistory, SecurityLog, UserActivityLog",
        "Force logout and security-log resolution",
        "Production fail-closed checks and secure cookies",
    ]),
    ("Backup & restore", C["cyan"], [
        "Manual backup, download and restore",
        "Auto beacon on tab close with 10-minute cooldown",
        "pg_dump preferred, dumpdata fallback",
        "Private storage outside the public media tree",
    ]),
    ("AI, bell & notices", C["secondary"], [
        "AI chat with 24 data tools and task approval",
        "Digital bell schedules, devices and kiosk notices",
        "In-app notifications, SMS / email logs and templates",
        "Rate limiting and provider audit trail",
    ]),
]
for i, (title, accent, items) in enumerate(features):
    col, row = i % 3, i // 3
    card(s, 0.72 + col * 4.03, 1.98 + row * 2.30, 3.82, 2.10, title,
         items=items, accent=accent, body_size=9.8)
txt(s, 0.74, 6.58, 11.8, 0.24,
    "Across the four maps: 23 apps  ·  222 models  ·  202 routes  ·  167 custom actions  ·  116 UI pages",
    size=9.8, color=C["primary"], bold=True)
notes(s, "This completes the inventory. Next we answer the 'who can operate it?' question "
         "with an explicit permission matrix.")

# ---------------------------------------------------------------------------
# Permission engine
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "How access is enforced",
       "A user's role is resolved into codename permissions before an API action runs.")
flow(s, 0.72, 1.98, 11.89, 1.54, [
    ("User", "Signed in with JWT access token"),
    ("UserRole", "One or more roles assigned"),
    ("Role", "One of 8 roles: Admin, Accountant, Teacher, Parent and more"),
    ("Permission", "module.action codename, e.g. fees.generate"),
], accent=C["primary"], size=11)
card(s, 0.72, 3.76, 5.78, 2.86, "Default guards", accent=C["success"],
     items=[
         "Every API is IsAuthenticated unless explicitly public",
         "28 permissions seeded across 8 modules",
         "3 system roles: Admin (all), Accountant (finance), Teacher (view)",
         "Money, approvals, reversals and deletions get extra role checks",
         "Public registration can only create PARENT accounts",
     ], body_size=10.4)
card(s, 6.82, 3.76, 5.79, 2.86, "Session & audit controls", accent=C["violet"],
     items=[
         "Access token 12 hours; refresh 7 days with rotation",
         "Rotated refresh tokens are blacklisted",
         "LoginHistory records IP, device and user agent",
         "AuditLog captures before / after snapshots",
         "Admins can view sessions and force logout",
     ], body_size=10.4)
notes(s, "Important nuance: ordinary CRUD is authenticated, while sensitive operations "
         "carry explicit role checks. Admin can create additional roles and grant granular "
         "codename permissions.")

# ---------------------------------------------------------------------------
# Role matrix 1
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Who can use what  /  module access",
       "Role-filtered navigation + API guards. Full = manage, Edit = daily entry, View = read-only, Self = own portal data.")
matrix_headers = ["Module", "Admin", "Accountant", "Receptionist", "Teacher",
                  "Librarian", "Student", "Parent"]
matrix_rows = [
    ["Admissions & students", "Full", "View", "Full", "View", "View", "Self", "Self"],
    ["Attendance & leave", "Full", "View", "View", "Edit", "—", "Self", "Self"],
    ["Exams, marks & CAS", "Full", "View", "View", "Edit", "—", "Self", "Self"],
    ["Fee setup & invoices", "Full", "Full", "—", "—", "—", "Self", "Self"],
    ["Payments & receipts", "Full", "Full", "—", "—", "—", "Self", "Self"],
    ["Accounting & vouchers", "Full", "Full", "—", "—", "—", "—", "—"],
    ["Income, expense, donations", "Full", "Full", "—", "—", "—", "—", "—"],
    ["HR & payroll", "Full", "View", "—", "—", "—", "—", "—"],
    ["Library", "Full", "View", "—", "—", "Full", "Self", "—"],
    ["Transport & hostel", "Full", "View", "—", "—", "—", "Self", "Self"],
    ["Inventory & assets", "Full", "View", "—", "—", "—", "—", "—"],
    ["Reports & dashboards", "Full", "Full", "—", "—", "View", "Self", "Self"],
    ["Settings, roles & backups", "Full", "—", "—", "—", "—", "—", "—"],
]
table(s, 0.72, 2.02, 11.89, 4.55, matrix_headers, matrix_rows,
      widths=[2.45, 1.02, 1.34, 1.48, 1.12, 1.24, 1.02, 1.02],
      body_size=8.2, head_size=8.4, row_h=[0.34] + [0.32] * 13,
      aligns=[PP_ALIGN.LEFT] + [PP_ALIGN.CENTER] * 7)
txt(s, 0.74, 6.68, 11.8, 0.24,
    "Legend:  Full = manage   ·   Edit = daily entry   ·   View = read-only   ·   Self = own / child's records via portal   ·   — = not shown by default",
    size=9.2, color=C["muted"])
notes(s, "This matrix follows the role-filtered sidebar in Layout.tsx: Admin sees all "
         "groups, Accountant almost all, Teacher Main/Academic/AI, Student/Parent Main/"
         "Academic/Communication/AI, Staff Main/AI, Librarian Main/Library/AI, and "
         "Receptionist Main/Academic/AI. Exact codename grants can be changed by an Admin.")

# ---------------------------------------------------------------------------
# Role matrix 2
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Who can approve  /  sensitive actions",
       "High-risk actions carry explicit backend role guards; Admin can change granular permissions.")
approval_headers = ["Sensitive action", "Admin", "Accountant", "Teacher", "Librarian",
                    "Receptionist", "Student / Parent", "Other staff"]
approval_rows = [
    ["Generate invoices in bulk", "Yes", "Yes", "No", "No", "No", "No", "No"],
    ["Record / reverse a payment", "Yes", "Yes", "No", "No", "No", "No", "No"],
    ["Post or reverse a voucher", "Yes", "Yes", "No", "No", "No", "No", "No"],
    ["Approve income / donation", "Yes", "Yes", "No", "No", "No", "No", "No"],
    ["Approve library stock / fine", "Yes", "Yes", "No", "Yes", "No", "No", "No"],
    ["Issue or cancel certificate", "Yes", "No", "No", "No", "No", "No", "No"],
    ["Delete exam session data", "Yes", "No", "No", "No", "No", "No", "No"],
    ["Approve / lock CAS batch", "Yes", "No", "Yes", "No", "No", "No", "No"],
    ["Force logout a user session", "Yes", "No", "No", "No", "No", "No", "No"],
    ["Create / restore a backup", "Yes", "No", "No", "No", "No", "No", "No"],
    ["AI modification task", "Approve", "Request", "Request", "Request", "Request", "Request", "Request"],
    ["Ring bell manually", "Yes", "Yes", "Yes", "No", "No", "No", "No"],
    ["Promote students / new year", "Yes", "No", "View", "No", "Edit", "No", "No"],
]
table(s, 0.72, 2.02, 11.89, 4.55, approval_headers, approval_rows,
      widths=[2.55, 1.10, 1.38, 1.12, 1.25, 1.50, 1.55, 1.30],
      body_size=8.0, head_size=8.2, row_h=[0.34] + [0.32] * 13,
      aligns=[PP_ALIGN.LEFT] + [PP_ALIGN.CENTER] * 7)
txt(s, 0.74, 6.68, 11.8, 0.24,
    "Request = can ask an AI action to run; an Admin must approve it before execution.  View = can see the result, not perform it.",
    size=9.2, color=C["muted"])
notes(s, "This is the clearest answer to 'who can operate sensitive features'. Finance "
         "actions are Admin/Accountant only; destructive and system-level actions are Admin only.")

# ---------------------------------------------------------------------------
# Sidebar visibility by role
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Sidebar visibility by role",
       "The navigation itself is role-filtered, so users never see links to pages they cannot use.")
visibility_headers = ["Role", "Main / Academic", "Setup / Finance", "Staff / Payroll",
                      "Library", "Facilities", "Reports / System", "AI"]
visibility_rows = [
    ["Admin", "✓", "✓", "✓", "✓", "✓", "✓", "✓"],
    ["Accountant", "✓", "✓", "✓", "✓", "✓", "✓", "✓"],
    ["Teacher", "✓", "—", "—", "—", "—", "—", "✓"],
    ["Student", "✓", "—", "—", "—", "—", "✓", "✓"],
    ["Parent", "✓", "—", "—", "—", "—", "✓", "✓"],
    ["Staff", "✓", "—", "—", "—", "—", "—", "✓"],
    ["Librarian", "✓", "—", "—", "✓", "—", "—", "✓"],
    ["Receptionist", "✓", "—", "—", "—", "—", "—", "✓"],
]
table(s, 0.72, 2.02, 11.89, 3.46, visibility_headers, visibility_rows,
      widths=[1.85, 1.72, 1.72, 1.62, 1.30, 1.40, 1.72, 0.90],
      body_size=9.3, head_size=8.6, row_h=[0.42] + [0.38] * 8,
      aligns=[PP_ALIGN.LEFT] + [PP_ALIGN.CENTER] * 7)
box(s, 0.72, 5.68, 11.89, 0.96, C["soft_blue"], radius=0.06,
    stroke="BFDBFE", stroke_w=0.75)
txt(s, 1.0, 5.86, 11.3, 0.62,
    "✓ = group visible in the sidebar; — = hidden for that role. Students and parents still reach "
    "their own records through dedicated portals, even when the staff-side group is hidden.",
    size=10.6, color=C["navy"], spacing=1.16)
notes(s, "This comes straight from Layout.tsx. The sidebar filters children by role, so a "
         "Teacher sees Main, Academic and AI, while a Librarian sees Main, Library and AI.")

# ---------------------------------------------------------------------------
# Interface depth
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Inside the interface",
       "Dedicated workflows where it matters; fast generic CRUD everywhere else.")
stat_strip(s, 0.72, 1.96, 11.89, 0.60, [
    ("191", "sidebar paths"), ("136", "page keys"), ("116", "UI pages"),
    ("8", "role dashboards"), ("359", "API calls"),
], accent=C["primary"])
ui_cards = [
    ("Cashier: 3 clear steps", C["success"], [
        "Search → collect → receipt",
        "Idempotency key prevents double posting",
        "Fine / discount confirmation prompts",
    ]),
    ("Student profile: 9 tabs", C["violet"], [
        "Personal, academic, guardian, facilities",
        "Attendance, marks, fee and payments",
        "Documents and downloadable records",
    ]),
    ("Setup registry", C["cyan"], [
        "7 groups: Academic to AI",
        "Tabs code-split for fast first paint",
        "Selection restored from the URL",
    ]),
    ("Built for real screens", C["warning"], [
        "Lazy-loaded pages and vendor chunks",
        "Responsive grids and scrollable tables",
        "BS date fields, print helpers, toasts",
    ]),
]
for i, (title, accent, items) in enumerate(ui_cards):
    col, row = i % 2, i // 2
    card(s, 0.72 + col * 6.05, 2.80 + row * 2.06, 5.84, 1.86, title,
         items=items, accent=accent, body_size=10.2)
txt(s, 0.74, 6.76, 11.8, 0.22,
    "≈65 API objects and ≈284 TypeScript types keep the frontend and backend contracts aligned.",
    size=9.5, color=C["muted"])
notes(s, "The FeeCollectionPage is the most detailed screen: it handles advances, scholarships, "
         "carry-forward dues, stale selections and authoritative backend receipts.")

# ---------------------------------------------------------------------------
# Role walkthrough 1
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "A day in the system  /  staff roles",
       "The same platform, seen through the four most active staff workspaces.")
day_roles = [
    ("Admin", C["primary"], [
        "Review dashboard, audit log and security events",
        "Manage users, roles, permissions and school setup",
        "Approve sensitive requests and force logout if needed",
        "Verify backups and month-end financial reports",
    ]),
    ("Accountant", C["success"], [
        "Generate monthly invoices for active students",
        "Record collections and print numbered receipts",
        "Post vouchers, reconcile bank and review ledger",
        "Close the month with collection and P&L reports",
    ]),
    ("Receptionist", C["cyan"], [
        "Register a new admission application",
        "Complete student profile, guardian and address details",
        "Set class, section and academic-year details",
        "Prepare records and guide parents through next steps",
    ]),
    ("Teacher", C["violet"], [
        "Mark daily attendance and manage leave requests",
        "Enter marks in bulk and set up CAS batches",
        "Publish progress cards and check class performance",
        "Use the teacher portal for students and payslips",
    ]),
]
for i, (title, accent, items) in enumerate(day_roles):
    col, row = i % 2, i // 2
    card(s, 0.72 + col * 6.05, 1.98 + row * 2.30, 5.84, 2.10, title,
         items=items, accent=accent, body_size=10.2)
notes(s, "Use this slide to narrate a typical school day. Each role only sees the tools "
         "relevant to their responsibilities.")

# ---------------------------------------------------------------------------
# Role walkthrough 2
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "A day in the system  /  families & support",
       "Self-service and service roles complete the picture.")
day_roles = [
    ("Student", C["primary"], [
        "Open portal to see invoices and outstanding dues",
        "View payment history and download receipts",
        "Check attendance, exam results and progress card",
        "See library issues, transport and hostel details",
    ]),
    ("Parent", C["success"], [
        "View child's dashboard, fees and payment status",
        "Follow attendance and academic progress",
        "Read school notices and submit a leave request",
        "Contact the school through recorded channels",
    ]),
    ("Librarian", C["warning"], [
        "Catalogue books, copies, authors and subjects",
        "Issue, renew and return books with member-rule checks",
        "Collect or waive fines and manage reservations",
        "Run acquisitions and stock verification cycles",
    ]),
    ("Transport / hostel / stores", C["secondary"], [
        "Maintain vehicles, trips, fuel and route fares",
        "Assign students to seats and beds by session",
        "Track room occupancy and hostel attendance",
        "Manage purchases, stock levels and asset records",
    ]),
]
for i, (title, accent, items) in enumerate(day_roles):
    col, row = i % 2, i // 2
    card(s, 0.72 + col * 6.05, 1.98 + row * 2.30, 5.84, 2.10, title,
         items=items, accent=accent, body_size=10.2)
notes(s, "Students and parents never see staff-only tools: their access is portal-based "
         "and limited to their own or their child's records.")

# ---------------------------------------------------------------------------
# Navigation map
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Feature & roles", "Where each feature lives in the UI",
       "The collapsible sidebar groups 116 pages into familiar working areas.")
nav = [
    ("Main & academics", C["primary"], [
        "Dashboard · Students · Admission",
        "Attendance · Examination · CAS",
        "Promotion wizard · Certificates",
    ]),
    ("Finance", C["success"], [
        "Fee Heads · Fee Structure · Invoices",
        "Payments · Collection · Due list",
        "Accounting · Income · Expenses · Reports",
    ]),
    ("Administration", C["violet"], [
        "HR · Payroll · Staff directory",
        "Inventory · Suppliers · Assets",
        "School setup · Branches · Settings",
    ]),
    ("Services & system", C["warning"], [
        "Library · Transport · Hostel",
        "Digital bell · AI chat · Notices",
        "Backup · Audit log · Security log",
    ]),
]
for i, (title, accent, items) in enumerate(nav):
    col, row = i % 2, i // 2
    card(s, 0.72 + col * 6.05, 1.98 + row * 2.26, 5.84, 2.06, title,
         items=items, accent=accent, body_size=10.8)
box(s, 0.72, 6.54, 11.89, 0.30, C["soft_blue"], radius=0.14)
txt(s, 0.98, 6.59, 11.4, 0.22,
    "Sidebar collapses from 240 px to 68 px; role badges and academic-year context stay visible in the sticky top bar.",
    size=9.6, color=C["navy"])
notes(s, "This helps new users find features. The sidebar, page titles and permission "
         "badges all reflect the signed-in role.")

# ---------------------------------------------------------------------------
# Section 07 - Live UI gallery
# ---------------------------------------------------------------------------
s = blank(prs)
divider(s, n(), "07", "Live UI Gallery",
        "The real product, not mock-ups",
        "Eleven screens captured directly from the running application, signed in as Admin. "
        "Every image in this section is an actual screenshot from localhost:3001.",
        ["11 live screens", "Real data", "Role-aware UI", "Desktop view"])
notes(s, "This section replaces diagrams with evidence: these are the screens the users "
         "actually open every day.")

# ---------------------------------------------------------------------------
# Gallery 1 - command centre and students
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Live UI gallery", "Command centre & students  /  1 of 5",
       "The admin overview and the student master - the two most-used starting points.")
screenshot(s, "01-admin-dashboard.jpeg", 0.72, 2.02, 5.79,
           "Admin dashboard", "Money, invoices, attendance, notices and charts in one view.")
screenshot(s, "02-students.jpeg", 6.82, 2.02, 5.79,
           "Student directory", "Searchable list with class stats, profile view and bulk import.")
notes(s, "The admin dashboard reads live aggregates from the backend; the student list is "
         "the entry point for admission, profile, promotion and fee views.")

# ---------------------------------------------------------------------------
# Gallery 2 - fee collection and invoices
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Live UI gallery", "Fee collection & invoices  /  2 of 5",
       "The cashier flow and the invoice register - the core of school billing.")
screenshot(s, "03-fee-collection.jpeg", 0.72, 2.02, 5.79,
           "Fee collection", "Three-step search → collect → receipt flow with live dues.")
screenshot(s, "04-invoices.jpeg", 6.82, 2.02, 5.79,
           "Invoice register", "Bulk-generated invoices, statuses, PDFs and recalculation.")
notes(s, "Fee collection is the most detailed screen in the app: advances, discounts, fines, "
         "scholarships and carry-forward dues are all settled here with idempotency protection.")

# ---------------------------------------------------------------------------
# Gallery 3 - payments and accounting
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Live UI gallery", "Payments & accounting  /  3 of 5",
       "Collections post to receipts and ledgers; accounting stays reconciled with them.")
screenshot(s, "05-payments.jpeg", 0.72, 2.02, 5.79,
           "Payment register", "Cash, bank and gateway collections with reversal controls.")
screenshot(s, "06-accounting.jpeg", 6.82, 2.02, 5.79,
           "Accounting workspace", "Chart of accounts, vouchers, bank books and trial balance.")
notes(s, "Every posted payment updates the student ledger. Vouchers can reference students, "
         "so fee income reconciles with collections instead of living in a separate spreadsheet.")

# ---------------------------------------------------------------------------
# Gallery 4 - payroll and library
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Live UI gallery", "Payroll & library  /  4 of 5",
       "Staff compensation and circulation are managed in dedicated workspaces.")
screenshot(s, "07-payroll-register.jpeg", 0.72, 2.02, 5.79,
           "Payroll register", "Payslip batches, payment status and printable salary register.")
screenshot(s, "08-library-dashboard.jpeg", 6.82, 2.02, 5.79,
           "Library dashboard", "Circulation trends, categories, members and recent activity.")
notes(s, "Payroll handles Nepali-month salary runs and paid-slip protection; the library "
         "dashboard turns issue / return activity into live charts.")

# ---------------------------------------------------------------------------
# Gallery 5 - reports, bell and AI
# ---------------------------------------------------------------------------
s = blank(prs)
header(s, n(), "Live UI gallery", "Insights & smart services  /  5 of 5",
       "Reports, the digital bell and AI are first-class parts of the same interface.")
screenshot(s, "09-reports.jpeg", 0.72, 2.12, 3.82,
           "Report centre", "Filter and export live school reports.")
screenshot(s, "10-digital-bell.jpeg", 4.76, 2.12, 3.82,
           "Digital bell display", "Kiosk with countdown, notices and school identity.")
screenshot(s, "11-ai-chat.jpeg", 8.80, 2.12, 3.82,
           "AI chat", "Conversational access with approval-gated actions.")
stat_strip(s, 0.72, 5.76, 11.89, 0.64, [
    ("191", "sidebar paths"), ("136", "page keys"), ("8", "role dashboards"),
    ("≈65", "API objects"), ("359", "API calls"),
], accent=C["primary"])
notes(s, "These three screens show the breadth of the product: reporting, campus automation "
         "and an AI assistant that can read live data but asks for approval before changing it.")

# ---------------------------------------------------------------------------
# Closing
# ---------------------------------------------------------------------------
s = blank(prs)
background(s, C["navy_deep"])
box(s, 8.0, -1.6, 8.0, 8.0, C["navy"], transparency=55000)
oval(s, 10.0, 0.7, 2.5, 2.5, C["primary"], transparency=82000)
oval(s, 11.4, 4.6, 1.8, 1.8, C["success"], transparency=82000)
box(s, 0.9, 1.55, 0.12, 0.62, C["secondary"], radius=0.1)
txt(s, 1.18, 1.60, 8.0, 0.3, "IN SUMMARY", size=11, color="93C5FD",
    bold=True, caps=True)
txt(s, 0.9, 2.28, 11.2, 1.3, "One school. One system.", size=38,
    color=C["white"], bold=True, font="Arial")
txt(s, 0.92, 3.58, 10.6, 0.9,
    "SchoolSoftware brings learning, finance and campus operations together - "
    "with the data, controls and reports a modern school needs.",
    size=16, color="CBD5E1", spacing=1.25)
for i, (value, label) in enumerate([
    ("23", "Django apps"), ("116", "UI pages"), ("100+", "API endpoints"),
    ("8", "user roles"),
]):
    x = 0.92 + i * 2.62
    box(s, x, 4.86, 2.36, 0.92, "213A78", radius=0.08)
    txt(s, x + 0.16, 4.98, 2.0, 0.36, value, size=20, color=C["white"],
        bold=True, font="Arial")
    txt(s, x + 0.16, 5.36, 2.0, 0.24, label, size=9.5, color="BFDBFE")
txt(s, 0.92, 6.36, 6.0, 0.4, "Thank you  ·  Questions & discussion",
    size=15, color=C["white"], bold=True)
footer(s, n(), dark=True)
notes(s, "Close by inviting a live demo of the fee → payment → receipt flow, then questions.")

# --- END OF SLIDES ---

output = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUTPUT
prs.save(output)
print(f"Saved {len(prs.slides._sldIdLst)} slides to {output}")
