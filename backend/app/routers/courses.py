from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_student
from app.params import Offset
from app.services import catalogue_service as cat

router = APIRouter(prefix="/courses", tags=["courses"])


@router.get("")
def list_courses(
    q: str | None = Query(default=None, max_length=100),
    electives_only: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    offset: Offset = 0,
    db: Session = Depends(get_db),
    user=Depends(current_student),
):
    total, courses = cat.search_courses(db, user.id, q, electives_only, limit, offset)
    body = {"total": total, "items": [cat.course_to_dict(c) for c in courses]}
    if q and total == 0:
        body["message"] = f"No courses match '{q}'."
    return body
