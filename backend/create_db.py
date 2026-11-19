"""Create the PostgreSQL database if it does not exist.

Uses psycopg 3 (the version pinned in requirements.txt) and reads credentials
from the environment / .env so the script also works against a remote server.
"""
import os

import psycopg
from psycopg import sql
from decouple import config

DB_NAME = config('DB_NAME', default='schoolsoftware')
DB_USER = config('DB_USER', default='postgres')
DB_PASSWORD = config('DB_PASSWORD', default='postgres')
DB_HOST = config('DB_HOST', default='localhost')
DB_PORT = config('DB_PORT', default='5432')
ADMIN_DB = os.environ.get('POSTGRES_ADMIN_DB', 'postgres')

try:
    with psycopg.connect(
        dbname=ADMIN_DB,
        user=DB_USER,
        password=DB_PASSWORD,
        host=DB_HOST,
        port=DB_PORT,
        autocommit=True,
        connect_timeout=5,
    ) as conn:
        exists = conn.execute(
            'SELECT 1 FROM pg_database WHERE datname = %s', (DB_NAME,)
        ).fetchone()
        if exists:
            print(f"Database '{DB_NAME}' already exists")
        else:
            conn.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(DB_NAME)))
            print(f"Database '{DB_NAME}' created")
except Exception as exc:  # pragma: no cover - operational script
    print(f'Error: {exc}')
    raise SystemExit(1)
