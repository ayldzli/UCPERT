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
async def upload(file: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(current_student)):
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    fmt = "?"
    try:
        if len(data) > MAX_UPLOAD_BYTES:
            raise ValidationFailed("The file is too large (max 5 MB).", [{"field": "file", "message": "Too large."}])
        fmt, parsed = parser.parse_and_validate(file.filename, file.content_type, data)
    except ServiceError as e:
        cat.record_failed_upload(db, user, file.filename or "upload", fmt, e.message)
        raise
    up = cat.store_curriculum(db, user, file.filename, fmt, parsed)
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
