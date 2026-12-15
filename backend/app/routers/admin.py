"""Admin endpoints (beyond the SRS). Every route requires an admin account – see app/services/admin_service.py."""

from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_admin
from app.params import InputModel, Offset, PathId
from app.services.admin_service import AdminService

router = APIRouter(prefix="/admin", tags=["admin"])


def get_admin_service(db: Session = Depends(get_db)) -> AdminService:
    return AdminService(db)


class CreateUserIn(InputModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=256)
    full_name: str = Field(max_length=120)
    role: str = Field(default="advisor", max_length=20)
    student_number: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default=None, max_length=120)


@router.get("/stats")
def stats(_admin=Depends(current_admin), svc: AdminService = Depends(get_admin_service)):
    return svc.stats()


@router.get("/users")
def list_users(
    role: Literal["student", "advisor", "admin"] | None = None,
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: Offset = 0,
    _admin=Depends(current_admin),
    svc: AdminService = Depends(get_admin_service),
):
    total, items = svc.list_users(role, q, limit, offset)
    return {"total": total, "items": items}


@router.get("/users/{user_id}")
def get_user(user_id: PathId, _admin=Depends(current_admin), svc: AdminService = Depends(get_admin_service)):
    return svc.get_user(user_id)


@router.post("/users", status_code=201)
def create_user(body: CreateUserIn, admin=Depends(current_admin), svc: AdminService = Depends(get_admin_service)):
    return svc.create_user(admin, body.model_dump())


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: PathId, admin=Depends(current_admin), svc: AdminService = Depends(get_admin_service)):
    svc.delete_user(admin, user_id)
    return Response(status_code=204)


@router.post("/users/{user_id}/logout")
def logout_user(user_id: PathId, admin=Depends(current_admin), svc: AdminService = Depends(get_admin_service)):
    return {"ended_sessions": svc.logout_user(admin, user_id)}


@router.get("/audit")
def audit(
    limit: int = Query(default=50, ge=1, le=200),
    offset: Offset = 0,
    _admin=Depends(current_admin),
    svc: AdminService = Depends(get_admin_service),
):
    total, items = svc.audit_log(limit, offset)
    return {"total": total, "items": items}
