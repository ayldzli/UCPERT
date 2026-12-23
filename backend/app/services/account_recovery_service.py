"""Forgot password and email verification (beyond the SRS).

- Password reset: `request_reset` always answers the same way (no hint whether an account exists – also not by
  timing: the email goes out after the response), sends a one-time
  link valid for PASSWORD_RESET_MINUTES, at most 3 per account per hour. `confirm_reset` sets the new password, ends
  every session (a reset usually means the old password is not safe) and counts as email verification.
- Email verification: a link is sent when someone registers; until they click it, the app shows a reminder.
  Accounts without a verification row (older accounts, admin-made accounts) count as verified.
Tokens are random (32 bytes) and stored only as SHA-256 digests, like session tokens.
"""

import logging
import secrets
from collections.abc import Callable
from datetime import timedelta

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import config, models
from app.logging_config import account_ref
from app.models import utcnow
from app.services import mailer, security
from app.services.auth_service import COMMON_MESSAGE, TOO_SHORT, password_problem, token_digest
from app.services.errors import ServiceUnavailable, TooManyRequests, ValidationFailed
from app.services.mailer import MailError
from app.services.rate_limiter import RateLimiter, forget_login_failures

log = logging.getLogger("ucpert.recovery")

reset_limiter = RateLimiter(3, 3600)  # reset emails per account per hour (over the limit: silently not sent)
RESEND_SECONDS = 60
VERIFY_DAYS = 7
INVALID_RESET = "This reset link is invalid or has expired. Request a new one."
INVALID_VERIFY = "This verification link is invalid or was already used."


def _new_token() -> str:
    return secrets.token_urlsafe(32)


def _commit(db: Session, failure: str):
    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable(failure) from exc


# ---------- password reset ----------


def request_reset(db: Session, email: str) -> Callable[[], None] | None:
    """Check whether a reset email should go out; the sending itself is returned as a function to run *after* the
    response. So an existing account answers as fast as an unknown one: the reply does not wait for the mail server
    (timing would otherwise show which emails have accounts). Returns None when nothing is to be sent."""
    email = (email or "").strip().lower()
    user = db.query(models.User).filter(models.User.email == email).first()
    if user is None:
        log.info("Password reset requested for unknown %s", account_ref(email))
        return None
    if reset_limiter.is_blocked(email):
        log.warning("Password reset not sent (rate limit) user=%s", user.id)
        return None
    reset_limiter.hit(email)  # counted now, so a burst of requests cannot get past the limit before any is sent
    user_id, to, name, bind = user.id, user.email, user.full_name, db.get_bind()

    def deliver() -> None:
        token = _new_token()
        try:
            mailer.send(
                to,
                "Reset your UCPERT password",
                f"Hello {name},\n\n"
                f"Someone asked to reset the password of your UCPERT account. To choose a new password, open:\n\n"
                f"{config.FRONTEND_URL}/reset-password?token={token}\n\n"
                f"The link works once and expires in {config.PASSWORD_RESET_MINUTES} minutes. "
                "If you did not ask for this, ignore this email – your password stays the same.\n\nUCPERT",
            )
        except MailError:
            return  # logged by the mailer; nothing saved, so an earlier emailed link keeps working
        # Saved only once the email is out; older unused links stop working (only the newest email counts).
        with Session(bind) as s:
            now = utcnow()
            s.query(models.PasswordResetToken).filter(
                models.PasswordResetToken.user_id == user_id, models.PasswordResetToken.used_at.is_(None)
            ).update({models.PasswordResetToken.used_at: now}, synchronize_session=False)
            s.add(
                models.PasswordResetToken(
                    user_id=user_id,
                    token_digest=token_digest(token),
                    created_at=now,
                    expires_at=now + timedelta(minutes=config.PASSWORD_RESET_MINUTES),
                )
            )
            try:
                s.commit()
            except SQLAlchemyError:
                s.rollback()
                log.error("Reset link sent but not saved user=%s – the user must request a new one", user_id)
                return
        log.info("Password reset email sent user=%s", user_id)

    return deliver


def confirm_reset(db: Session, token: str, new_password: str) -> None:
    now = utcnow()
    row = (
        db.query(models.PasswordResetToken)
        .filter(models.PasswordResetToken.token_digest == token_digest(token or ""))
        .first()
    )
    if row is None or row.used_at is not None or row.expires_at <= now:
        raise ValidationFailed(INVALID_RESET, [{"field": "token", "message": INVALID_RESET}])
    problem = password_problem(new_password)
    if problem:
        message = "Use at least 8 characters." if problem == TOO_SHORT else COMMON_MESSAGE
        raise ValidationFailed("The new password is not allowed.", [{"field": "new_password", "message": message}])
    user = row.user
    if security.verify_password(new_password, user.password_hash):
        raise ValidationFailed(
            "The new password is the same as the old one.",
            [{"field": "new_password", "message": "Choose a password you have not used here."}],
        )
    user.password_hash = security.hash_password(new_password)
    row.used_at = now
    db.query(models.SessionToken).filter(models.SessionToken.user_id == user.id).delete(synchronize_session=False)
    verification = db.get(models.EmailVerification, user.id)
    if verification is not None and verification.verified_at is None:
        verification.verified_at = now  # they used a link sent to this address
        verification.token_digest = None
    _commit(db, "The password could not be changed. Nothing was changed.")
    reset_limiter.reset(user.email)
    forget_login_failures(user.email)
    log.info("Password reset done user=%s (all sessions ended)", user.id)


# ---------- email verification ----------


def is_verified(db: Session, user: models.User) -> bool:
    row = db.get(models.EmailVerification, user.id)
    return row is None or row.verified_at is not None


def send_verification(db: Session, user: models.User) -> None:
    """(Re)send the verification link. Raises TooManyRequests within RESEND_SECONDS of the last email."""
    now = utcnow()
    row = db.get(models.EmailVerification, user.id)
    if row is not None and row.verified_at is not None:
        return
    if row is not None and (now - row.sent_at).total_seconds() < RESEND_SECONDS:
        wait = RESEND_SECONDS - int((now - row.sent_at).total_seconds())
        raise TooManyRequests("A verification email was just sent. Try again in a minute.", wait)
    token = _new_token()
    # Sent first, saved after: if the mail server fails, nothing changes – the earlier link still works and
    # "Send again" is not blocked by an email that never went out. (MailError reaches the caller.)
    mailer.send(
        user.email,
        "Confirm your UCPERT email address",
        f"Hello {user.full_name},\n\nPlease confirm that this is your email address:\n\n"
        f"{config.FRONTEND_URL}/verify-email?token={token}\n\n"
        f"The link works for {VERIFY_DAYS} days. If you did not create a UCPERT account, ignore this email.\n\nUCPERT",
    )
    if row is None:
        row = models.EmailVerification(user_id=user.id)
        db.add(row)
    row.token_digest = token_digest(token)
    row.sent_at = now
    _commit(db, "The verification email could not be prepared. Please try again.")
    log.info("Verification email sent user=%s", user.id)


def verify(db: Session, token: str) -> None:
    row = (
        db.query(models.EmailVerification)
        .filter(models.EmailVerification.token_digest == token_digest(token or ""))
        .first()
    )
    if row is None or (utcnow() - row.sent_at).days >= VERIFY_DAYS:
        raise ValidationFailed(INVALID_VERIFY, [{"field": "token", "message": INVALID_VERIFY}])
    row.verified_at = utcnow()
    row.token_digest = None
    _commit(db, "Your email could not be confirmed. Please try again.")
    log.info("Email verified user=%s", row.user_id)
