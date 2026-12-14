"""Sharing Service: students share a draft plan with a named advisor (SDD UC-2, CD-1, SM-1)."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.deps import current_advisor, current_student
from app.services import plan_service as ps
from app.services import security
from app.services.errors import Forbidden, NotFound, ValidationFailed

router = APIRouter(tags=["sharing"])


class ShareIn(BaseModel):
    advisor_email: str


class ReviewIn(BaseModel):
    comment: str = Field(default="", max_length=2000)


@router.post("/plans/{plan_id}/share", status_code=201)
def share(plan_id: int, body: ShareIn, db: Session = Depends(get_db), user=Depends(current_student)):
    plan = ps.get_plan(db, plan_id, user)
    if plan.status == "empty":
        raise ValidationFailed("Add at least one course before sharing the plan.")
    advisor = db.query(models.User).filter_by(email=body.advisor_email.strip().lower(), role="advisor").first()
    if advisor is None:
        raise NotFound("No academic advisor account uses that email.")
    perm = models.SharePermission(share_token=security.new_token(), plan_id=plan.id, advisor_id=advisor.id)
    db.add(perm)
    plan.status = "shared"
    db.commit()
    return {"share_token": perm.share_token, "advisor": advisor.email, "status": plan.status}


@router.delete("/plans/{plan_id}/share/{token}", status_code=204)
def revoke(plan_id: int, token: str, db: Session = Depends(get_db), user=Depends(current_student)):
    ps.get_plan(db, plan_id, user)
    perm = db.query(models.SharePermission).filter_by(share_token=token, plan_id=plan_id).first()
    if perm is None:
        raise NotFound("Share link not found.")
    perm.is_revoked = True
    db.commit()


def _verified(db: Session, token: str, advisor) -> models.SharePermission:
    perm = db.query(models.SharePermission).filter_by(share_token=token).first()
    if perm is None or perm.is_revoked:
        raise NotFound("This shared plan is not available.")
    if perm.advisor_id != advisor.id:
        raise Forbidden("This plan was not shared with you.")
    return perm


@router.get("/shared/{token}")
def review_plan(token: str, db: Session = Depends(get_db), advisor=Depends(current_advisor)):
    perm = _verified(db, token, advisor)
    plan = perm.plan
    student = db.get(models.User, plan.owner_id)
    return {
        "student": {"name": student.full_name, "student_number": student.student_number},
        "timetable": ps.timetable(plan),
        "conflicts": ps.conflict_report(plan),
        "prerequisite_warnings": ps.prerequisite_warnings(plan, student),
    }


@router.post("/shared/{token}/review")
def submit_review(token: str, body: ReviewIn, db: Session = Depends(get_db), advisor=Depends(current_advisor)):
    perm = _verified(db, token, advisor)
    perm.plan.status = "reviewed"
    perm.plan.advisor_comment = body.comment
    db.commit()
    return {"plan_id": perm.plan_id, "status": "reviewed"}
