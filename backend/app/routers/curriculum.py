import logging

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import Field
from sqlalchemy.orm import Session

from app.config import MAX_UPLOAD_BYTES
from app.database import get_db
from app.deps import current_student
from app.params import BodyId, InputModel
from app.services import catalog_service
from app.services import catalogue_service as cat
from app.services import curriculum_parser as parser
from app.services import transcript_service as transcript
from app.services.catalog_service import CatalogService
from app.services.errors import ServiceError, ValidationFailed

router = APIRouter(prefix="/curriculum", tags=["curriculum"])
log = logging.getLogger("ucpert.curriculum")


@router.post("/upload", status_code=201)
def upload(file: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(current_student)):
    # BUG-14: a plain `def` endpoint runs in FastAPI's thread pool. As `async def` the slow parsing and
    # database work ran on the event loop and froze every other request until the upload finished.
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    # BUG-13: the filename is stored as text; drop NUL characters and keep it to the column size
    filename = (file.filename or "upload").replace("\x00", "")[:255] or "upload"
    fmt = "?"
    try:
        if len(data) > MAX_UPLOAD_BYTES:
            raise ValidationFailed("The file is too large (max 5 MB).", [{"field": "file", "message": "Too large."}])
        fmt, parsed = parser.parse_and_validate(filename, file.content_type, data)
    except ServiceError as e:
        cat.record_failed_upload(db, user, filename, fmt, e.message)
        problems = len(e.details) if isinstance(e.details, list) else 0
        log.info(
            "Upload rejected user=%s format=%s bytes=%s reason=%r problems=%s",
            user.id,
            fmt,
            len(data),
            e.message,
            problems,
        )
        raise
    up = cat.store_curriculum(db, user, filename, fmt, parsed)
    log.info(
        "Upload accepted user=%s upload=%s format=%s bytes=%s courses=%s",
        user.id,
        up.id,
        fmt,
        len(data),
        len(parsed["courses"]),
    )
    return {
        "upload_id": up.id,
        "status": up.status,
        "format": fmt,
        "program": up.program,
        "course_count": len(parsed["courses"]),
        "completed_course_count": len(parsed["completed_courses"]),
        "message": "Curriculum validated and ready to use.",
    }


@router.get("/active")
def active(db: Session = Depends(get_db), user=Depends(current_student)):
    up = cat.require_active_upload(db, user.id)
    return {
        "upload_id": up.id,
        "filename": up.filename,
        "format": up.file_format,
        "program": up.program,
        "status": up.status,
        "course_count": len(up.courses),
        # Beyond the SRS: where it came from – null for an uploaded file, else the department curriculum
        # (with update_available when the admin has replaced it since the student selected it).
        "catalog": catalog_service.selection_info(db, up),
    }


class SelectIn(InputModel):
    catalog_id: BodyId


@router.post("/select", status_code=201)
def select(body: SelectIn, db: Session = Depends(get_db), user=Depends(current_student)):
    """Use a department curriculum (beyond the SRS): it becomes the active curriculum, like an upload.
    Completed courses are kept."""
    up = CatalogService(db).select(user, body.catalog_id)
    return {
        "upload_id": up.id,
        "status": up.status,
        "format": up.file_format,
        "program": up.program,
        "course_count": len(up.courses),
        "completed_course_count": len(user.completed_courses),
        "catalog": catalog_service.selection_info(db, up),
        "message": "Department curriculum selected and ready to use.",
    }


class CompletedIn(InputModel):
    code: str = Field(max_length=20)
    grade: str = Field(max_length=2)


class CompletedListIn(InputModel):
    courses: list[CompletedIn]


@router.get("/completed")
def get_completed(db: Session = Depends(get_db), user=Depends(current_student)):
    """The student's completed courses (beyond the SRS); `grades` lists the valid letter grades, best first."""
    return {"items": transcript.completed_courses(db, user), "grades": transcript.GRADES}


@router.put("/completed")
def put_completed(body: CompletedListIn, db: Session = Depends(get_db), user=Depends(current_student)):
    """Replace the whole list of completed courses (beyond the SRS)."""
    items = transcript.replace_completed(db, user, [c.model_dump() for c in body.courses])
    return {"items": items, "grades": transcript.GRADES}
