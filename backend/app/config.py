"""Application settings, read from environment variables.

Values can also come from a `backend/.env` file (git-ignored; see `.env.example`). Variables that are
already set in the shell win over the file. Never commit real credentials.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./ucpert_dev.db")
SESSION_TTL_HOURS = int(os.getenv("SESSION_TTL_HOURS", "12"))
PASSWORD_HASH_ITERATIONS = int(os.getenv("PASSWORD_HASH_ITERATIONS", "120000"))
# BUG-10: how many password hashes may run at the same time. Each takes a whole CPU core for a moment; without a
# limit a burst of logins took every core and conflict checks waited (p95 80 → 640 ms). Default: half the cores.
PASSWORD_HASH_CONCURRENCY = max(1, int(os.getenv("PASSWORD_HASH_CONCURRENCY", "0")) or (os.cpu_count() or 2) // 2)
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(5 * 1024 * 1024)))
# Largest number of rows read from an uploaded Excel sheet (protects memory against huge sheets).
MAX_XLSX_ROWS = int(os.getenv("MAX_XLSX_ROWS", "5000"))
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
# Failed logins allowed per (IP address, email) within the window, before 429 Too Many Requests.
LOGIN_RATE_LIMIT = int(os.getenv("LOGIN_RATE_LIMIT", "5"))
LOGIN_RATE_WINDOW = int(os.getenv("LOGIN_RATE_WINDOW", "60"))  # seconds
# Database connection pool (PostgreSQL), per server process. A request that cannot get a connection within
# DB_POOL_TIMEOUT seconds gets 503 "busy" instead of hanging (BUG-27).
DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "20"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "20"))
DB_POOL_TIMEOUT = float(os.getenv("DB_POOL_TIMEOUT", "10"))
# Logging: level (DEBUG/INFO/WARNING/ERROR), optional file (rotated daily) and how many days of files to keep.
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")
LOG_FILE = os.getenv("LOG_FILE", "")
LOG_BACKUP_DAYS = int(os.getenv("LOG_BACKUP_DAYS", "14"))
# Advisor accounts: registering with role "advisor" needs this code. Empty (the default) means
# advisors cannot self-register at all – create them with `scripts/create_advisor.py`.
ADVISOR_REGISTRATION_CODE = os.getenv("ADVISOR_REGISTRATION_CODE", "")

# Email (beyond the SRS): password reset and email verification links.
# MAIL_BACKEND: "outbox" (default) writes each email as a .eml file into MAIL_OUTBOX_DIR – for local development,
# open the file and click the link; "smtp" sends it (SMTP_* below); "memory" is for tests.
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
MAIL_BACKEND = os.getenv("MAIL_BACKEND", "outbox").strip().lower()
MAIL_BACKENDS = ("outbox", "smtp", "memory")
if MAIL_BACKEND not in MAIL_BACKENDS:
    # A typo (e.g. "smpt") must not quietly write the emails to files instead of sending them.
    raise RuntimeError(f"MAIL_BACKEND={MAIL_BACKEND!r} is not one of: {', '.join(MAIL_BACKENDS)}")
MAIL_OUTBOX_DIR = os.getenv("MAIL_OUTBOX_DIR", "outbox")
MAIL_FROM = os.getenv("MAIL_FROM", "UCPERT <no-reply@ucpert.local>")
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_STARTTLS = os.getenv("SMTP_STARTTLS", "true").lower() != "false"
PASSWORD_RESET_MINUTES = int(os.getenv("PASSWORD_RESET_MINUTES", "30"))
