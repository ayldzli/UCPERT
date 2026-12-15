"""Application settings, read from environment variables.

Never commit real credentials: set DATABASE_URL in your shell or a local .env file.
"""

import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./ucpert_dev.db")
SESSION_TTL_HOURS = int(os.getenv("SESSION_TTL_HOURS", "12"))
PASSWORD_HASH_ITERATIONS = int(os.getenv("PASSWORD_HASH_ITERATIONS", "120000"))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(5 * 1024 * 1024)))
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
# Failed logins allowed per (IP address, email) within the window, before 429 Too Many Requests.
LOGIN_RATE_LIMIT = int(os.getenv("LOGIN_RATE_LIMIT", "5"))
LOGIN_RATE_WINDOW = int(os.getenv("LOGIN_RATE_WINDOW", "60"))  # seconds
