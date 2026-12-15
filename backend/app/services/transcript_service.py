"""The student's completed courses and grades, typed in on the Curriculum page (beyond the SRS).

They belong to the student, not to a curriculum: uploading a file merges the file's completed courses into this
list, and selecting a department curriculum leaves it untouched. Prerequisite checks read it.
"""

import logging

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.services import catalogue_service as cat
from app.services.curriculum_parser import CODE_RE
from app.services.errors import ServiceUnavailable, ValidationFailed
from app.services.prerequisite_validator import GRADE_POINTS

log = logging.getLogger("ucpert.transcript")

GRADES = list(GRADE_POINTS)  # AA … FF, best first
MAX_COMPLETED = 300


def normalise_code(code: str) -> str:
    return code.strip().upper().replace(" ", "")


def completed_courses(db: Session, user: models.User) -> list[dict]:
    """Completed courses sorted by code, with the title when the active curriculum has that course."""
    up = cat.active_upload(db, user.id)
    titles = {c.code.replace(" ", ""): c.title for c in up.courses} if up else {}
    return [
        {"code": cc.course_code, "grade": cc.grade, "title": titles.get(cc.course_code)}
        for cc in sorted(user.completed_courses, key=lambda cc: cc.course_code)
    ]


def replace_completed(db: Session, user: models.User, items: list[dict]) -> list[dict]:
    """Replace the whole list (the page sends every row). Every problem is reported with its row."""
    errors, seen, clean = [], set(), []
    if len(items) > MAX_COMPLETED:
        raise ValidationFailed(
            f"At most {MAX_COMPLETED} completed courses.", [{"field": "courses", "message": "Too many rows."}]
        )
    for i, item in enumerate(items):
        code = normalise_code(item["code"])
        grade = item["grade"].strip().upper()
        if not CODE_RE.match(code):
            errors.append({"field": f"courses[{i}].code", "message": "Use a course code like CS101 or BLM1011."})
        elif code in seen:
            errors.append({"field": f"courses[{i}].code", "message": f"{code} is listed twice."})
        if grade not in GRADE_POINTS:
            errors.append({"field": f"courses[{i}].grade", "message": "Choose a letter grade from AA to FF."})
        seen.add(code)
        clean.append((code, grade))
    if errors:
        raise ValidationFailed("Some completed courses are invalid.", errors)
    try:
        user.completed_courses.clear()
        db.flush()  # delete the old rows first, so a re-added code does not hit the unique rule
        user.completed_courses.extend(models.CompletedCourse(course_code=c, grade=g) for c, g in clean)
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable("Your completed courses could not be saved. Nothing was changed.") from exc
    log.info("Completed courses saved user=%s count=%s", user.id, len(clean))
    return completed_courses(db, user)
