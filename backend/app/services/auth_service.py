"""Auth & Access Service (SDD Fig. 1, CD-1).

The service depends on two small repository objects so it can be unit tested with mocks,
without a database.
"""

import re
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.config import SESSION_TTL_HOURS
from app.services import security
from app.services.errors import Conflict, ServiceUnavailable, Unauthorized, ValidationFailed

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ROLES = {"student", "advisor"}


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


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


class SessionRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, user_id: int, token: str, expires_at: datetime):
        s = models.SessionToken(token=token, user_id=user_id, expires_at=expires_at)
        self.db.add(s)
        self.db.commit()
        return s

    def get(self, token: str):
        return self.db.get(models.SessionToken, token)

    def revoke(self, token: str):
        s = self.db.get(models.SessionToken, token)
        if s:
            s.revoked = True
            self.db.commit()


class AuthService:
    def __init__(self, users, sessions, ttl_hours: int = SESSION_TTL_HOURS):
        self.users = users
        self.sessions = sessions
        self.ttl = timedelta(hours=ttl_hours)

    def register(
        self,
        email: str,
        password: str,
        full_name: str,
        role: str = "student",
        student_number: str | None = None,
        department: str | None = None,
    ):
        errors = []
        email = (email or "").strip().lower()
        if not EMAIL_RE.match(email):
            errors.append({"field": "email", "message": "Enter a valid email address."})
        if not password or len(password) < 8:
            errors.append({"field": "password", "message": "Password must be at least 8 characters."})
        if not full_name or not full_name.strip():
            errors.append({"field": "full_name", "message": "Full name is required."})
        if role not in ROLES:
            errors.append({"field": "role", "message": "Role must be 'student' or 'advisor'."})
        if errors:
            raise ValidationFailed("Registration details are invalid.", errors)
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
            # Same message for unknown email and wrong password, so accounts cannot be enumerated.
            if not user or not security.verify_password(password or "", user.password_hash):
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

    def logout(self, token: str):
        self.sessions.revoke(token)
