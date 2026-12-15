"""Admin endpoints (beyond the SRS). Every route requires an admin account – see app/services/admin_service.py."""

from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from pydantic import Field
from sqlalchemy.orm import Session

from app.config import MAX_UPLOAD_BYTES
from app.database import get_db
from app.deps import current_admin
from app.params import InputModel, Offset, PathId
from app.services import catalog_service
from app.services import curriculum_parser as parser
from app.services.admin_service import AdminService
from app.services.catalog_service import CatalogService
from app.services.errors import ValidationFailed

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


# ---------- department curricula (shared with every student; beyond the SRS) ----------


def _read_catalog_file(file: UploadFile) -> dict:
    """Parse and validate an uploaded curriculum file exactly like a student upload."""
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValidationFailed("The file is too large (max 5 MB).", [{"field": "file", "message": "Too large."}])
    filename = (file.filename or "upload").replace("\x00", "")[:255] or "upload"
    _, parsed = parser.parse_and_validate(filename, file.content_type, data)
    return parsed


def _catalog_out(c, removed: dict) -> dict:
    return {**catalog_service.summary(c), "removed": removed}


@router.get("/catalogs")
def list_catalogs(_admin=Depends(current_admin), db: Session = Depends(get_db)):
    svc = CatalogService(db)
    counts = svc.student_counts()
    return [catalog_service.summary(c, counts.get(c.id, 0)) for c in svc.list()]


@router.post("/catalogs", status_code=201)
def create_catalog(
    file: UploadFile = File(...),
    # Defaults instead of required: a blank field then gets the same clear message as a missing one.
    university: str = Form(default="", max_length=500),
    department: str = Form(default="", max_length=500),
    term: str = Form(default="", max_length=500),
    source: str | None = Form(default=None, max_length=1000),
    admin=Depends(current_admin),
    db: Session = Depends(get_db),
):
    # A plain `def`: parsing runs in the thread pool, not on the event loop (BUG-14).
    meta = catalog_service.clean_meta(university, department, term, source)
    c, removed = CatalogService(db).create(admin, meta, _read_catalog_file(file))
    return _catalog_out(c, removed)


@router.put("/catalogs/{catalog_id}")
def replace_catalog(
    catalog_id: PathId,
    file: UploadFile = File(...),
    source: str | None = Form(default=None, max_length=1000),
    admin=Depends(current_admin),
    db: Session = Depends(get_db),
):
    svc = CatalogService(db)
    existing = svc.get(catalog_id)
    if source is not None:
        source = catalog_service.clean_meta(existing.university, existing.department, existing.term, source)["source"]
    c, removed = svc.replace(admin, catalog_id, _read_catalog_file(file), source)
    return _catalog_out(c, removed)


@router.delete("/catalogs/{catalog_id}", status_code=204)
def delete_catalog(catalog_id: PathId, admin=Depends(current_admin), db: Session = Depends(get_db)):
    CatalogService(db).delete(admin, catalog_id)
    return Response(status_code=204)
