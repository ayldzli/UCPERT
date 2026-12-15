"""Curriculum storage and Catalogue Service (SRS FR-05..FR-09; SDD Fig. 1, SM-2)."""

from sqlalchemy import func, or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app import models
from app.services.errors import NotFound, ServiceUnavailable, ValidationFailed


def active_upload(db: Session, user_id: int):
    return (
        db.query(models.CurriculumUpload)
        .filter_by(owner_id=user_id, status="active")
        .order_by(models.CurriculumUpload.id.desc())
        .first()
    )


def require_active_upload(db: Session, user_id: int):
    up = active_upload(db, user_id)
    if up is None:
        raise NotFound("No curriculum uploaded yet. Upload a JSON, PDF or Excel (.xlsx) curriculum first.")
    return up


def record_failed_upload(db: Session, user: models.User, filename: str, fmt: str, detail: str):
    """AD-1 / SM-2: a failed upload is logged but the existing active curriculum is kept."""
    try:
        db.add(
            models.CurriculumUpload(
                owner_id=user.id, filename=filename, file_format=fmt, status="failed", error_detail=detail
            )
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()


def store_curriculum(
    db: Session,
    user: models.User,
    filename: str,
    fmt: str,
    data: dict,
    catalog: models.CatalogCurriculum | None = None,
):
    """Save a validated curriculum and supersede the previous one in a single transaction.
    With `catalog`, the copy is linked to that department curriculum and its current version."""
    try:
        for old in db.query(models.CurriculumUpload).filter_by(owner_id=user.id, status="active"):
            old.status = "superseded"
        upload = models.CurriculumUpload(
            owner_id=user.id, filename=filename, file_format=fmt, status="active", program=data.get("program")
        )
        db.add(upload)
        for c in data["courses"]:
            course = models.Course(
                code=c["code"],
                title=c["title"],
                credits=c["credits"],
                is_elective=c["is_elective"],
                category=c["category"],
            )
            course.prerequisites = [
                models.PrerequisiteRule(required_code=p["code"], min_grade=p["min_grade"]) for p in c["prerequisites"]
            ]
            for s in c["sections"]:
                section = models.CourseSection(
                    section_code=s["section"], instructor=s.get("instructor"), available_seats=s.get("seats")
                )
                section.meetings = [
                    models.TimeSlot(
                        day_of_week=m["day"], start_time=m["start"], end_time=m["end"], location=m.get("location")
                    )
                    for m in s["meetings"]
                ]
                course.sections.append(section)
            upload.courses.append(course)
        if data.get("completed_courses"):
            existing = {cc.course_code: cc for cc in user.completed_courses}
            for cc in data["completed_courses"]:
                if cc["code"] in existing:
                    existing[cc["code"]].grade = cc["grade"]
                else:
                    user.completed_courses.append(models.CompletedCourse(course_code=cc["code"], grade=cc["grade"]))
        if catalog is not None:
            db.flush()  # gives the upload its id
            db.add(
                models.CatalogSelection(upload_id=upload.id, catalog_id=catalog.id, catalog_version=catalog.updated_at)
            )
        db.commit()
        db.refresh(upload)
        return upload
    except SQLAlchemyError as exc:
        db.rollback()  # NFR-REL-04: nothing half-saved, old curriculum stays active
        raise ServiceUnavailable("The curriculum could not be saved. Your previous data is unchanged.") from exc


def search_courses(
    db: Session, user_id: int, q: str | None = None, electives_only: bool = False, limit: int = 50, offset: int = 0
):
    up = require_active_upload(db, user_id)
    query = (
        db.query(models.Course)
        .filter(models.Course.upload_id == up.id)
        .options(
            selectinload(models.Course.sections).selectinload(models.CourseSection.meetings),
            selectinload(models.Course.prerequisites),
        )
    )
    if q:
        q = q.strip()
        if len(q) > 100:
            raise ValidationFailed("Search text is too long.", [{"field": "q", "message": "Max 100 characters."}])

        # BUG-06: escape LIKE wildcards so '%' or '_' are searched literally
        def esc(text):
            return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

        code_like = f"%{esc(q.lower().replace(' ', ''))}%"
        title_like = f"%{esc(q.lower())}%"
        query = query.filter(
            or_(
                func.lower(models.Course.code).like(code_like, escape="\\"),
                func.lower(models.Course.title).like(title_like, escape="\\"),
            )
        )
    if electives_only:
        query = query.filter(models.Course.is_elective.is_(True))
    total = query.count()
    return total, query.order_by(models.Course.code).offset(offset).limit(limit).all()


def get_section(db: Session, user_id: int, section_id: int) -> models.CourseSection:
    up = require_active_upload(db, user_id)
    section = (
        db.query(models.CourseSection)
        .join(models.Course)
        .filter(models.CourseSection.id == section_id, models.Course.upload_id == up.id)
        .options(selectinload(models.CourseSection.meetings))
        .first()
    )
    if section is None:
        raise NotFound(f"Section {section_id} was not found in your curriculum.")
    return section


def course_to_dict(c: models.Course) -> dict:
    return {
        "id": c.id,
        "code": c.code,
        "title": c.title,
        "credits": c.credits,
        "is_elective": c.is_elective,
        "category": c.category,
        "prerequisites": [{"code": p.required_code, "min_grade": p.min_grade} for p in c.prerequisites],
        "sections": [section_to_dict(s) for s in c.sections],
    }


def section_to_dict(s: models.CourseSection) -> dict:
    return {
        "id": s.id,
        "section": s.section_code,
        "instructor": s.instructor,
        "available_seats": s.available_seats,
        "meetings": [
            {"day": m.day_of_week, "start": m.start_time, "end": m.end_time, "location": m.location} for m in s.meetings
        ],
        "time_unavailable": not s.meetings,
    }
