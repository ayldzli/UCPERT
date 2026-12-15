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
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(5 * 1024 * 1024)))
# Largest number of rows read from an uploaded Excel sheet (protects memory against huge sheets).
MAX_XLSX_ROWS = int(os.getenv("MAX_XLSX_ROWS", "5000"))
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
# The backend's address as calendar apps see it, for calendar subscription links (beyond the SRS). Google Calendar
# can only subscribe to an https address on the internet – localhost works for Apple Calendar on this computer only.
PUBLIC_API_URL = os.getenv("PUBLIC_API_URL", "http://localhost:8000").rstrip("/")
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
