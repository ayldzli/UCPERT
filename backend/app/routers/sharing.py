"""Sharing endpoints – thin layer over SharingService (SDD UC-2)."""

from fastapi import APIRouter, Depends, Response
from pydantic import Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_advisor, current_student
from app.params import InputModel, PathId
from app.services import plan_service as ps
from app.services.sharing_service import SharingService

router = APIRouter(tags=["sharing"])


class ShareIn(InputModel):
    advisor_email: str = Field(max_length=255)


class ReviewIn(InputModel):
    comment: str = Field(default="", max_length=2000)


def get_sharing_service(db: Session = Depends(get_db)) -> SharingService:
    return SharingService(db)


@router.post("/plans/{plan_id}/share", status_code=201)
def share(
    plan_id: PathId,
    body: ShareIn,
    db: Session = Depends(get_db),
    user=Depends(current_student),
    sharing: SharingService = Depends(get_sharing_service),
):
    return sharing.share(ps.get_plan(db, plan_id, user), body.advisor_email)


@router.get("/plans/{plan_id}/shares")
def list_shares(
    plan_id: PathId,
    db: Session = Depends(get_db),
    user=Depends(current_student),
    sharing: SharingService = Depends(get_sharing_service),
):
    return sharing.shares_of(ps.get_plan(db, plan_id, user))


@router.delete("/plans/{plan_id}/share/{token}", status_code=204)
def revoke(
    plan_id: PathId,
    token: str,
    db: Session = Depends(get_db),
    user=Depends(current_student),
    sharing: SharingService = Depends(get_sharing_service),
):
    sharing.revoke(ps.get_plan(db, plan_id, user), token)
    return Response(status_code=204)


@router.get("/shared")
def shared_with_me(advisor=Depends(current_advisor), sharing: SharingService = Depends(get_sharing_service)):
    return sharing.shared_with(advisor)


@router.get("/shared/{token}")
def review_plan(token: str, advisor=Depends(current_advisor), sharing: SharingService = Depends(get_sharing_service)):
    return sharing.shared_view(token, advisor)


@router.post("/shared/{token}/review")
def submit_review(
    token: str,
    body: ReviewIn,
    advisor=Depends(current_advisor),
    sharing: SharingService = Depends(get_sharing_service),
):
    return sharing.submit_review(token, advisor, body.comment)
