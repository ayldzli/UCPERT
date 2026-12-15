"""Server logging (beyond the SRS) – Python's standard `logging`, no extra dependency.

- One logger tree, "ucpert" (+ "ucpert.request", "ucpert.auth", ...). Level from LOG_LEVEL (default INFO).
- Always to the console; also to LOG_FILE if set, rotated at midnight and kept for LOG_BACKUP_DAYS days.
- Every line carries the request id of the request that wrote it (or "-" outside a request).
- Privacy: code never logs passwords, tokens or file contents, and identifies people by user id. As a safety net,
  RedactFilter masks anything that still looks like a bearer token or a password value.
"""

import hashlib
import logging
import re
from contextvars import ContextVar
from logging.handlers import TimedRotatingFileHandler
from pathlib import Path

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")
user_id_var: ContextVar[str] = ContextVar("user_id", default="-")

FORMAT = "%(asctime)s %(levelname)-7s %(name)s [%(request_id)s] %(message)s"

_SECRET_PATTERNS = [
    # Tokens inside URL paths: share links (/shared/<token>) and calendar feeds (/calendar/<token>.ics).
    (re.compile(r"(/(?:shared|calendar)/)[A-Za-z0-9_-]{8,}"), r"\1***"),
    (re.compile(r"(?i)(bearer\s+)[A-Za-z0-9._~+/=-]{8,}"), r"\1***"),
    (re.compile(r'(?i)("?(?:password|token|access_token|share_token|advisor_code)"?\s*[:=]\s*"?)[^"\s,}]+'), r"\1***"),
]


def redact(text: str) -> str:
    for pattern, replacement in _SECRET_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


def account_ref(email: str | None) -> str:
    """A short, stable pseudonym for an email address, so failed logins for the same account can be linked in the
    log without writing the address itself."""
    return "acct-" + hashlib.sha256((email or "").strip().lower().encode("utf-8")).hexdigest()[:10]


class RequestContextFilter(logging.Filter):
    """Adds the current request id to every record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()
        return True


class RedactFilter(logging.Filter):
    """Safety net: masks secrets that slipped into a message or its arguments."""

    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        cleaned = redact(message)
        if cleaned != message:
            record.msg, record.args = cleaned, None
        return True


_HANDLER_MARK = "_ucpert_handler"


def setup_logging(level: str = "INFO", log_file: str | None = None, backup_days: int = 14) -> logging.Logger:
    """Configure the "ucpert" logger. Safe to call more than once (handlers are replaced, not duplicated)."""
    logger = logging.getLogger("ucpert")
    logger.setLevel(getattr(logging, (level or "INFO").upper(), logging.INFO))
    logger.propagate = False
    for h in [h for h in logger.handlers if getattr(h, _HANDLER_MARK, False)]:
        logger.removeHandler(h)
        h.close()

    handlers: list[logging.Handler] = [logging.StreamHandler()]
    if log_file:
        Path(log_file).parent.mkdir(parents=True, exist_ok=True)
        handlers.append(
            TimedRotatingFileHandler(log_file, when="midnight", backupCount=backup_days, encoding="utf-8", utc=True)
        )
    for h in handlers:
        setattr(h, _HANDLER_MARK, True)
        h.setFormatter(logging.Formatter(FORMAT))
        h.addFilter(RequestContextFilter())
        h.addFilter(RedactFilter())
        logger.addHandler(h)
    return logger
