"""Sending email (beyond the SRS): password reset and email verification links.

MAIL_BACKEND picks how:
- "outbox" (default): writes every email as a .eml file into MAIL_OUTBOX_DIR. For local development – open the
  newest file and use the link. The folder holds live links, so it is git-ignored; never share it.
- "smtp": sends through SMTP_HOST (STARTTLS unless SMTP_STARTTLS=false). Credentials only from the environment.
- "memory": keeps messages in `SENT` – for tests.
The message text is never logged (it contains a one-time link).
"""

import logging
import smtplib
from email.message import EmailMessage
from email.utils import make_msgid
from pathlib import Path

from app import config
from app.models import utcnow
from app.services.errors import ServiceUnavailable

log = logging.getLogger("ucpert.mail")

SENT: list[EmailMessage] = []


class MailError(ServiceUnavailable):
    """The email could not be sent (503 when it reaches the client)."""


def build(to: str, subject: str, body: str) -> EmailMessage:
    msg = EmailMessage()
    msg["From"] = config.MAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg["Message-ID"] = make_msgid(domain="ucpert.local")
    msg.set_content(body)
    return msg


def send(to: str, subject: str, body: str) -> None:
    msg = build(to, subject, body)
    backend = config.MAIL_BACKEND
    try:
        if backend == "memory":
            SENT.append(msg)
        elif backend == "smtp":
            with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=10) as smtp:
                if config.SMTP_STARTTLS:
                    smtp.starttls()
                if config.SMTP_USERNAME:
                    smtp.login(config.SMTP_USERNAME, config.SMTP_PASSWORD)
                smtp.send_message(msg)
        else:
            folder = Path(config.MAIL_OUTBOX_DIR)
            folder.mkdir(parents=True, exist_ok=True)
            stamp = utcnow().strftime("%Y%m%d-%H%M%S-%f")
            (folder / f"{stamp}.eml").write_bytes(bytes(msg))
    except (OSError, smtplib.SMTPException) as exc:
        log.error("Email could not be sent (%s): %s", backend, type(exc).__name__)
        raise MailError("The email could not be sent. Please try again later.") from exc
    log.info("Email sent (%s) subject=%r", backend, subject)
