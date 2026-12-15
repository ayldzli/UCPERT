from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.config import MAX_UPLOAD_BYTES
from app.database import get_db
from app.deps import current_student
from app.services import catalogue_service as cat
from app.services import curriculum_parser as parser
from app.services.errors import ServiceError, ValidationFailed

router = APIRouter(prefix="/curriculum", tags=["curriculum"])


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
        raise
    up = cat.store_curriculum(db, user, filename, fmt, parsed)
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
    }
