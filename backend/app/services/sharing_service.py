"""Sharing Service: a student shares a draft plan with a named advisor (SDD Fig. 1, UC-2, CD-1, SM-1).

The service receives the database session in its constructor, so unit tests can pass a mock.
Routers only parse the request, check who is logged in, and call these methods.
"""

import logging

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.services import plan_service as ps
from app.services import security
from app.services.errors import Forbidden, NotFound, ServiceUnavailable, ValidationFailed

log = logging.getLogger("ucpert.sharing")


def release_shared_status(db: Session, plan: models.DraftPlan) -> None:
    """SM-1: a "Shared" plan that no advisor can open any more (last link revoked, advisor account deleted) goes
    back to its draft status. A "Reviewed" plan keeps its status and comment."""
    if plan.status != "shared":
        return
    still_shared = db.query(models.SharePermission.id).filter_by(plan_id=plan.id, is_revoked=False).first() is not None
    if not still_shared:
        ps.refresh_status(plan)


class SharingService:
    def __init__(self, db: Session):
        self.db = db

    def _commit(self, failure_message: str):
        try:
            self.db.commit()
        except SQLAlchemyError as exc:
            self.db.rollback()  # NFR-REL-04: nothing half-saved
            raise ServiceUnavailable(failure_message) from exc

    def share(self, plan: models.DraftPlan, advisor_email: str) -> dict:
        """SM-1: Valid Draft / Has Conflicts -> Shared. `plan` must already be checked to belong to the student."""
        if plan.status == "empty":
            raise ValidationFailed("Add at least one course before sharing the plan.")
        email = (advisor_email or "").strip().lower()
        advisor = self.db.query(models.User).filter_by(email=email, role="advisor").first()
        if advisor is None:
            raise NotFound("No academic advisor account uses that email.")
        # Already shared with this advisor: reuse that link, so the advisor's inbox never shows the plan twice.
        perm = (
            self.db.query(models.SharePermission)
            .filter_by(plan_id=plan.id, advisor_id=advisor.id, is_revoked=False)
            .order_by(models.SharePermission.id)
            .first()
        )
        already = perm is not None
        if perm is None:
            perm = models.SharePermission(share_token=security.new_token(), plan_id=plan.id, advisor_id=advisor.id)
            self.db.add(perm)
        plan.status = "shared"  # also when re-sharing after an edit: the advisor is asked to look again
        self._commit("The plan could not be shared. Please try again.")
        log.info("Plan shared plan=%s student=%s advisor=%s again=%s", plan.id, plan.owner_id, advisor.id, already)
        return {
            "share_token": perm.share_token,
            "advisor": advisor.email,
            "status": plan.status,
            "already_shared": already,
        }

    def revoke(self, plan: models.DraftPlan, token: str) -> None:
        perm = self.db.query(models.SharePermission).filter_by(share_token=token, plan_id=plan.id).first()
        if perm is None:
            raise NotFound("Share link not found.")
        perm.is_revoked = True
        self.db.flush()
        release_shared_status(self.db, plan)
        self._commit("The share link could not be revoked. Please try again.")
        log.info("Share revoked plan=%s advisor=%s", plan.id, perm.advisor_id)

    def shares_of(self, plan: models.DraftPlan) -> list[dict]:
        """BUG-19: the student's active share links for one plan, so they can be revoked later."""
        perms = (
            self.db.query(models.SharePermission)
            .filter_by(plan_id=plan.id, is_revoked=False)
            .order_by(models.SharePermission.id)
            .all()
        )
        advisors = {
            u.id: u for u in self.db.query(models.User).filter(models.User.id.in_({p.advisor_id for p in perms}))
        }
        return [
            {
                "share_token": p.share_token,
                "advisor": advisors[p.advisor_id].email,
                "advisor_name": advisors[p.advisor_id].full_name,
                "shared_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in perms
        ]

    def shared_with(self, advisor: models.User) -> list[dict]:
        """BUG-19: every plan currently shared with this advisor, newest first (the advisor's inbox)."""
        perms = (
            self.db.query(models.SharePermission)
            .filter_by(advisor_id=advisor.id, is_revoked=False)
            .order_by(models.SharePermission.id.desc())
            .all()
        )
        out = []
        for p in perms:
            student = self.db.get(models.User, p.plan.owner_id)
            out.append(
                {
                    "share_token": p.share_token,
                    "plan_id": p.plan_id,
                    "semester": p.plan.semester,
                    "status": p.plan.status,
                    "student": {"name": student.full_name, "student_number": student.student_number},
                    "shared_at": p.created_at.isoformat() if p.created_at else None,
                }
            )
        return out

    def verified(self, token: str, advisor: models.User) -> models.SharePermission:
        """SharePermission.verifyAccess (CD-1): only the named advisor, and only while not revoked."""
        perm = self.db.query(models.SharePermission).filter_by(share_token=token).first()
        if perm is None or perm.is_revoked:
            raise NotFound("This shared plan is not available.")
        if perm.advisor_id != advisor.id:
            log.warning("Shared plan refused: not shared with advisor=%s (plan=%s)", advisor.id, perm.plan_id)
            raise Forbidden("This plan was not shared with you.")
        return perm

    def shared_view(self, token: str, advisor: models.User) -> dict:
        perm = self.verified(token, advisor)
        plan = perm.plan
        student = self.db.get(models.User, plan.owner_id)
        return {
            "student": {"name": student.full_name, "student_number": student.student_number},
            "timetable": ps.timetable(plan),
            "conflicts": ps.conflict_report(plan),
            "prerequisite_warnings": ps.prerequisite_warnings(plan, student),
        }

    def submit_review(self, token: str, advisor: models.User, comment: str) -> dict:
        """SM-1: Shared -> Reviewed."""
        perm = self.verified(token, advisor)
        perm.plan.status = "reviewed"
        perm.plan.advisor_comment = comment
        self._commit("The review could not be saved. Please try again.")
        log.info("Plan reviewed plan=%s advisor=%s", perm.plan_id, advisor.id)
        return {"plan_id": perm.plan_id, "status": "reviewed"}
