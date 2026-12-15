"""Admin Service – user management, statistics and the audit log (beyond the SRS).

Safety rules:
- Admin accounts are created only on the server (scripts/create_admin.py), never through the API.
- Through the API an admin can create advisors and students, but not admins.
- An admin cannot delete or log out themselves or another admin through the API.
- Every change is written to the AdminAction audit log in the same transaction as the change itself.
"""

import logging

from sqlalchemy import func, or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.services.auth_service import AuthService, SessionRepository, UserRepository
from app.services.errors import Forbidden, NotFound, ServiceUnavailable, ValidationFailed

CREATABLE_ROLES = ("student", "advisor")
log = logging.getLogger("ucpert.admin")


class AdminService:
    def __init__(self, db: Session):
        self.db = db
        self.users = UserRepository(db)

    # ---------- reading ----------

    def _user(self, user_id: int) -> models.User:
        user = self.db.get(models.User, user_id)
        if user is None:
            raise NotFound("User not found.")
        return user

    def user_summary(self, u: models.User, plans: int = 0, uploads: int = 0) -> dict:
        return {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role,
            "student_number": u.student_number,
            "department": u.department,
            "created_at": u.created_at.isoformat() if u.created_at else None,
            "plan_count": plans,
            "upload_count": uploads,
        }

    def _counts(self, column, ids: list[int]) -> dict[int, int]:
        if not ids:
            return {}
        rows = self.db.query(column, func.count()).filter(column.in_(ids)).group_by(column).all()
        return dict(rows)

    def list_users(self, role: str | None, q: str | None, limit: int, offset: int) -> tuple[int, list[dict]]:
        query = self.db.query(models.User)
        if role:
            query = query.filter(models.User.role == role)
        if q and q.strip():
            esc = q.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            like = f"%{esc}%"
            query = query.filter(
                or_(
                    func.lower(models.User.email).like(like, escape="\\"),
                    func.lower(models.User.full_name).like(like, escape="\\"),
                    func.lower(func.coalesce(models.User.student_number, "")).like(like, escape="\\"),
                )
            )
        total = query.count()
        users = query.order_by(models.User.id).offset(offset).limit(limit).all()
        ids = [u.id for u in users]
        plans = self._counts(models.DraftPlan.owner_id, ids)
        uploads = self._counts(models.CurriculumUpload.owner_id, ids)
        return total, [self.user_summary(u, plans.get(u.id, 0), uploads.get(u.id, 0)) for u in users]

    def get_user(self, user_id: int) -> dict:
        u = self._user(user_id)
        plans = self.db.query(models.DraftPlan).filter_by(owner_id=u.id).order_by(models.DraftPlan.id).all()
        uploads = self.db.query(models.CurriculumUpload).filter_by(owner_id=u.id).count()
        active_sessions = (
            self.db.query(models.SessionToken)
            .filter(models.SessionToken.user_id == u.id, models.SessionToken.revoked.is_(False))
            .count()
        )
        body = self.user_summary(u, len(plans), uploads)
        body["plans"] = [{"id": p.id, "semester": p.semester, "status": p.status} for p in plans]
        body["active_sessions"] = active_sessions
        return body

    def stats(self) -> dict:
        def grouped(column):
            return dict(self.db.query(column, func.count()).group_by(column).all())

        return {
            "users": {"total": self.db.query(models.User).count(), **grouped(models.User.role)},
            "curriculum_uploads": grouped(models.CurriculumUpload.status),
            "plans": grouped(models.DraftPlan.status),
            "active_share_links": self.db.query(models.SharePermission).filter_by(is_revoked=False).count(),
        }

    def audit_log(self, limit: int, offset: int) -> tuple[int, list[dict]]:
        query = self.db.query(models.AdminAction)
        rows = query.order_by(models.AdminAction.id.desc()).offset(offset).limit(limit).all()
        return query.count(), [
            {
                "id": a.id,
                "admin": a.admin_email,
                "action": a.action,
                "target": a.target_email,
                "details": a.details,
                "at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in rows
        ]

    # ---------- changing (each one audited) ----------

    def _audit(self, admin: models.User, action: str, target_email: str | None, details: str | None = None):
        self.db.add(
            models.AdminAction(
                admin_id=admin.id, admin_email=admin.email, action=action, target_email=target_email, details=details
            )
        )

    def _commit(self, failure: str):
        try:
            self.db.commit()
        except SQLAlchemyError as exc:
            self.db.rollback()
            raise ServiceUnavailable(failure) from exc

    def create_user(self, admin: models.User, data: dict) -> dict:
        if data.get("role") not in CREATABLE_ROLES:
            raise ValidationFailed(
                "Admins can create student and advisor accounts only.",
                [
                    {
                        "field": "role",
                        "message": "Role must be 'student' or 'advisor'. Admins are created on the server.",
                    }
                ],
            )
        auth = AuthService(self.users, SessionRepository(self.db))
        # The audit row is added first, so register()'s commit saves the account and its audit entry together.
        self._audit(admin, "create_user", (data.get("email") or "").strip().lower(), f"role={data['role']}")
        try:
            user = auth.register(**data, trusted=True)
        except Exception:
            self.db.rollback()  # validation error, duplicate email or database error: no account, no audit row
            raise
        log.info("Admin created account admin=%s user=%s role=%s", admin.id, user.id, user.role)
        return self.user_summary(user)

    def _guard(self, admin: models.User, target: models.User, what: str):
        if target.id == admin.id or target.role == "admin":
            log.warning("Admin action refused admin=%s action=%s target=%s", admin.id, what, target.id)
        if target.id == admin.id:
            raise Forbidden(f"You cannot {what} your own account here. Use your account settings instead.")
        if target.role == "admin":
            raise Forbidden(f"Admins cannot {what} other admins through the API.")

    def delete_user(self, admin: models.User, user_id: int) -> None:
        target = self._user(user_id)
        self._guard(admin, target, "delete")
        email, role = target.email, target.role
        self._audit(admin, "delete_user", email, f"role={role}")
        try:
            self.users.delete_with_data(target)  # one transaction: the audit row and the deletion together
        except SQLAlchemyError as exc:
            raise ServiceUnavailable("The account could not be deleted. Nothing was changed.") from exc
        log.info("Admin deleted account admin=%s user=%s role=%s", admin.id, user_id, role)

    def logout_user(self, admin: models.User, user_id: int) -> int:
        target = self._user(user_id)
        self._guard(admin, target, "log out")
        ended = (
            self.db.query(models.SessionToken)
            .filter(models.SessionToken.user_id == target.id, models.SessionToken.revoked.is_(False))
            .update({models.SessionToken.revoked: True}, synchronize_session=False)
        )
        self._audit(admin, "logout_user", target.email, f"sessions={ended}")
        self._commit("The sessions could not be ended. Please try again.")
        log.info("Admin ended sessions admin=%s user=%s sessions=%s", admin.id, target.id, ended)
        return ended
