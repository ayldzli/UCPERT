"""Auth & Access Service (SDD Fig. 1, CD-1).

The service depends on two small repository objects so it can be unit tested with mocks,
without a database.
"""

import hashlib
import hmac
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.config import ADVISOR_REGISTRATION_CODE, SESSION_TTL_HOURS
from app.services import security
from app.services.errors import Conflict, Forbidden, ServiceUnavailable, Unauthorized, ValidationFailed

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ROLES = {"student", "advisor"}  # roles anyone can ask for when registering
TRUSTED_ROLES = ROLES | {"admin"}  # admins exist only via scripts/create_admin.py


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


# The most common passwords of 8+ characters (and the Turkish "sifre"/"şifre" ones). Length alone let these
# through; they are the first guesses of any attacker. Compared case-insensitively.
COMMON_PASSWORDS = frozenset(
    {
        "password",
        "password1",
        "password12",
        "password123",
        "passw0rd",
        "12345678",
        "123456789",
        "1234567890",
        "11111111",
        "00000000",
        "87654321",
        "qwerty12",
        "qwerty123",
        "qwertyui",
        "1q2w3e4r",
        "abcdefgh",
        "abc12345",
        "iloveyou",
        "letmein1",
        "sunshine",
        "football",
        "baseball",
        "welcome1",
        "sifre123",
        "şifre123",
        "sifresifre",
        "12341234",
        "asdfghjk",
        "zaq12wsx",
    }
)


TOO_SHORT = "short"
TOO_COMMON = "common"
COMMON_MESSAGE = "This password is too common. Choose one that is harder to guess."


def password_problem(password: str) -> str | None:
    """TOO_SHORT or TOO_COMMON when a new password is not acceptable, None when it is fine."""
    if len(password) < 8:
        return TOO_SHORT
    if password.lower() in COMMON_PASSWORDS:
        return TOO_COMMON
    return None


class UserRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_email(self, email: str):
        return self.db.query(models.User).filter(models.User.email == email).first()

    def add(self, user: models.User):
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)
        return user

    def release(self) -> None:
        """Give the connection back to the pool before slow work (password hashing) – BUG-27."""
        from app.database import release_connection

        release_connection(self.db)

    def delete_with_data(self, user: models.User) -> None:
        """Delete the account and everything that belongs to it, in one transaction (beyond the SRS).

        Done explicitly (not only via ON DELETE CASCADE) so it also works on SQLite, where foreign keys are off."""
        db = self.db
        try:
            self._delete_with_data(user)
        except Exception:
            db.rollback()  # all or nothing
            raise

    def _delete_with_data(self, user: models.User) -> None:
        db = self.db
        plan_ids = [p.id for p in db.query(models.DraftPlan.id).filter(models.DraftPlan.owner_id == user.id)]
        # Plans of *other* students that were shared with this user (an advisor): they may stop being "Shared"
        affected = [
            pid
            for (pid,) in db.query(models.SharePermission.plan_id)
            .filter(models.SharePermission.advisor_id == user.id, models.SharePermission.plan_id.notin_(plan_ids))
            .distinct()
        ]
        # Share links of the user's plans, and links shared *with* the user if they are an advisor
        db.query(models.SharePermission).filter(
            models.SharePermission.plan_id.in_(plan_ids) | (models.SharePermission.advisor_id == user.id)
        ).delete(synchronize_session=False)
        if affected:
            from app.services.sharing_service import release_shared_status  # late import: avoids an import cycle

            db.flush()
            for plan in db.query(models.DraftPlan).filter(models.DraftPlan.id.in_(affected)):
                release_shared_status(db, plan)
        for plan in db.query(models.DraftPlan).filter(models.DraftPlan.owner_id == user.id):
            db.delete(plan)  # cascades to its planned sections
        for upload in db.query(models.CurriculumUpload).filter(models.CurriculumUpload.owner_id == user.id):
            db.delete(upload)  # cascades to courses, sections, meeting times and prerequisite rules
        db.flush()  # delete those first: on PostgreSQL deleting the user would also cascade to them in the database
        db.query(models.SessionToken).filter(models.SessionToken.user_id == user.id).delete(synchronize_session=False)
        db.query(models.PasswordResetToken).filter(models.PasswordResetToken.user_id == user.id).delete(
            synchronize_session=False
        )
        db.query(models.EmailVerification).filter(models.EmailVerification.user_id == user.id).delete(
            synchronize_session=False
        )
        # The admin audit log stays (it records the email as text); only the link to the deleted admin is cleared.
        db.query(models.AdminAction).filter(models.AdminAction.admin_id == user.id).update(
            {models.AdminAction.admin_id: None}, synchronize_session=False
        )
        db.delete(user)  # cascades to completed courses
        db.commit()


def token_digest(token: str) -> str:
    """Sessions are stored as SHA-256 digests, so a leaked database does not contain usable tokens (BUG-25)."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class SessionRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, user_id: int, token: str, expires_at: datetime):
        # Housekeeping (BUG-25): drop this user's expired or revoked sessions so the table does not grow forever.
        self.db.query(models.SessionToken).filter(
            models.SessionToken.user_id == user_id,
            (models.SessionToken.expires_at <= _now()) | models.SessionToken.revoked.is_(True),
        ).delete(synchronize_session=False)
        s = models.SessionToken(token=token_digest(token), user_id=user_id, expires_at=expires_at)
        self.db.add(s)
        self.db.commit()
        return s

    def get(self, token: str):
        return self.db.get(models.SessionToken, token_digest(token))

    def revoke_all_except(self, user_id: int, keep_token: str) -> int:
        """End all the user's active sessions except the one with `keep_token`; commits (with any pending change)."""
        keep = token_digest(keep_token)
        try:
            ended = (
                self.db.query(models.SessionToken)
                .filter(
                    models.SessionToken.user_id == user_id,
                    models.SessionToken.token != keep,
                    models.SessionToken.revoked.is_(False),
                )
                .update({models.SessionToken.revoked: True}, synchronize_session=False)
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        return ended

    def revoke(self, token: str):
        s = self.db.get(models.SessionToken, token_digest(token))
        if s:
            s.revoked = True
            self.db.commit()


_dummy_hash: str | None = None


def _dummy_password_hash() -> str:
    """A real hash to check against when the email is unknown, so both cases take the same time (BUG-21)."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = security.hash_password("not-a-real-password")
    return _dummy_hash


class AuthService:
    def __init__(
        self, users, sessions, ttl_hours: int = SESSION_TTL_HOURS, advisor_code: str = ADVISOR_REGISTRATION_CODE
    ):
        self.users = users
        self.sessions = sessions
        self.ttl = timedelta(hours=ttl_hours)
        self.advisor_code = advisor_code

    def register(
        self,
        email: str,
        password: str,
        full_name: str,
        role: str = "student",
        student_number: str | None = None,
        department: str | None = None,
        advisor_code: str | None = None,
        trusted: bool = False,
    ):
        """`trusted=True` is only for server-side code (scripts, AdminService): it may create advisors without
        the code and admins. The public /auth/register endpoint never sets it."""
        errors = []
        email = (email or "").strip().lower()
        if not EMAIL_RE.match(email):
            errors.append({"field": "email", "message": "Enter a valid email address."})
        problem = password_problem(password or "")
        if problem:
            message = "Password must be at least 8 characters." if problem == TOO_SHORT else COMMON_MESSAGE
            errors.append({"field": "password", "message": message})
        if not full_name or not full_name.strip():
            errors.append({"field": "full_name", "message": "Full name is required."})
        if role not in (TRUSTED_ROLES if trusted else ROLES):
            errors.append({"field": "role", "message": "Role must be 'student' or 'advisor'."})
        if errors:
            raise ValidationFailed("Registration details are invalid.", errors)
        if role == "advisor" and not trusted and not self._advisor_code_ok(advisor_code):
            # BUG-20: anyone could create an advisor account. Advisors now need the code set by the
            # department (ADVISOR_REGISTRATION_CODE) or are created with scripts/create_advisor.py.
            raise Forbidden(
                "Advisor accounts need a valid advisor registration code.",
                [{"field": "advisor_code", "message": "Ask the department for the advisor registration code."}],
            )
        try:
            if self.users.get_by_email(email):
                raise Conflict("An account with this email already exists.")
            user = models.User(
                email=email,
                full_name=full_name.strip(),
                role=role,
                password_hash=security.hash_password(password),
                student_number=student_number,
                department=department,
            )
            return self.users.add(user)
        except SQLAlchemyError as exc:
            raise ServiceUnavailable("Could not create the account. Please try again.") from exc

    def login(self, email: str, password: str) -> str:
        email = (email or "").strip().lower()
        try:
            user = self.users.get_by_email(email)
            self.users.release()  # do not hold a database connection during the slow hash (BUG-27)
            # Same message *and the same hashing work* for an unknown email and a wrong password,
            # so accounts cannot be found by message or by response time (BUG-21).
            stored = user.password_hash if user else _dummy_password_hash()
            if not security.verify_password(password or "", stored) or not user:
                raise Unauthorized("Incorrect email or password.")
            token = security.new_token()
            self.sessions.create(user.id, token, _now() + self.ttl)
            return token
        except SQLAlchemyError as exc:
            raise ServiceUnavailable("Login is temporarily unavailable.") from exc

    def resolve(self, token: str):
        """Return the user for a valid session token, else raise Unauthorized."""
        if not token:
            raise Unauthorized("Authentication required.")
        session = self.sessions.get(token)
        if session is None or session.revoked or session.expires_at <= _now():
            raise Unauthorized("Your session has ended. Please log in again.")
        return session.user

    def _advisor_code_ok(self, given: str | None) -> bool:
        if not self.advisor_code:
            return False
        return hmac.compare_digest((given or "").encode("utf-8"), self.advisor_code.encode("utf-8"))

    def change_password(self, user, current_password: str, new_password: str, keep_token: str) -> int:
        """Change the password after re-checking the current one (beyond the SRS).

        Every other session of the user is ended, so a stolen session stops working; the session that made the
        change (`keep_token`) stays logged in. Returns how many sessions were ended."""
        if not security.verify_password(current_password or "", user.password_hash):
            raise Forbidden(
                "Current password is incorrect. Your password was not changed.",
                [{"field": "current_password", "message": "Enter your current password."}],
            )
        new_password = new_password or ""
        problem = password_problem(new_password)
        if problem:
            short = problem == TOO_SHORT
            raise ValidationFailed(
                "The new password is too short." if short else "The new password is too common.",
                [{"field": "new_password", "message": "Use at least 8 characters." if short else COMMON_MESSAGE}],
            )
        if security.verify_password(new_password, user.password_hash):
            raise ValidationFailed(
                "The new password is the same as the current one.",
                [{"field": "new_password", "message": "Choose a password you have not used here."}],
            )
        try:
            user.password_hash = security.hash_password(new_password)
            ended = self.sessions.revoke_all_except(user.id, keep_token)
        except SQLAlchemyError as exc:
            raise ServiceUnavailable("The password could not be changed. Nothing was changed.") from exc
        return ended

    def delete_account(self, user, password: str) -> None:
        """Permanently delete the user's account and data after re-checking the password."""
        if not security.verify_password(password or "", user.password_hash):
            raise Forbidden(
                "Password is incorrect. Your account was not deleted.",
                [{"field": "password", "message": "Enter your current password to confirm."}],
            )
        try:
            self.users.delete_with_data(user)
        except SQLAlchemyError as exc:
            raise ServiceUnavailable("The account could not be deleted. Nothing was changed.") from exc

    def logout(self, token: str):
        self.sessions.revoke(token)
