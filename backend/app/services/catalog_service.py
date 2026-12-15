"""Department curricula shared by an admin and selected by students (beyond the SRS).

Copy-on-select: selecting a department curriculum stores a copy as the student's active curriculum, exactly like an
uploaded file (`catalogue_service.store_curriculum`). Everything that works on the student's courses – search,
planner, conflicts, alternatives, prerequisites, electives, "outdated" plans – therefore needs no change.
The student's completed courses belong to the student and are never touched by a selection.

Shared curricula hold course facts only: instructor names (personal data) and completed-course grades in an
uploaded file are dropped when the admin uploads it.
"""

import json
import logging

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.models import utcnow
from app.params import contains_nul
from app.services import catalogue_service as cat
from app.services.errors import Conflict, NotFound, ServiceUnavailable, ValidationFailed

log = logging.getLogger("ucpert.catalog")

META_LIMITS = {"university": 120, "department": 120, "term": 30, "source": 300}
REQUIRED_META = ("university", "department", "term")


def clean_meta(university: str, department: str, term: str, source: str | None) -> dict:
    """Trimmed catalog details; every problem is reported with its field."""
    values = {"university": university, "department": department, "term": term, "source": source}
    errors, clean = [], {}
    for field, limit in META_LIMITS.items():
        value = (values[field] or "").strip()
        if field in REQUIRED_META and not value:
            errors.append({"field": field, "message": f"{field.capitalize()} is required."})
        elif len(value) > limit:
            errors.append({"field": field, "message": f"Use at most {limit} characters."})
        elif contains_nul(value):
            errors.append({"field": field, "message": "NUL characters are not allowed."})
        clean[field] = value or None
    if errors:
        raise ValidationFailed("The department curriculum details are invalid.", errors)
    return clean


def strip_personal_data(parsed: dict) -> tuple[dict, dict]:
    """Remove instructor names and completed courses from a parsed curriculum; return what was removed."""
    instructors = 0
    courses = []
    for c in parsed["courses"]:
        sections = []
        for s in c["sections"]:
            if s.get("instructor"):
                instructors += 1
            sections.append({**s, "instructor": None})
        courses.append({**c, "sections": sections})
    removed = {"instructors": instructors, "completed_courses": len(parsed.get("completed_courses") or [])}
    return {"program": parsed.get("program"), "courses": courses, "completed_courses": []}, removed


def summary(c: models.CatalogCurriculum, students: int | None = None) -> dict:
    body = {
        "id": c.id,
        "university": c.university,
        "department": c.department,
        "term": c.term,
        "program": c.program,
        "course_count": c.course_count,
        "source": c.source,
        "updated_at": c.updated_at.isoformat() + "Z",
    }
    if students is not None:
        body["students"] = students
    return body


class CatalogService:
    def __init__(self, db: Session):
        self.db = db

    # ---------- reading ----------

    def get(self, catalog_id: int) -> models.CatalogCurriculum:
        c = self.db.get(models.CatalogCurriculum, catalog_id)
        if c is None:
            raise NotFound(f"Department curriculum {catalog_id} was not found.")
        return c

    def list(self) -> list[models.CatalogCurriculum]:
        return (
            self.db.query(models.CatalogCurriculum)
            .order_by(
                models.CatalogCurriculum.university,
                models.CatalogCurriculum.department,
                models.CatalogCurriculum.term.desc(),
            )
            .all()
        )

    def student_counts(self) -> dict[int, int]:
        """How many students currently use each department curriculum (their active copy came from it)."""
        rows = (
            self.db.query(models.CatalogSelection.catalog_id, func.count())
            .join(models.CurriculumUpload, models.CurriculumUpload.id == models.CatalogSelection.upload_id)
            .filter(models.CurriculumUpload.status == "active", models.CatalogSelection.catalog_id.isnot(None))
            .group_by(models.CatalogSelection.catalog_id)
            .all()
        )
        return dict(rows)

    # ---------- admin ----------

    def _ensure_unique(self, meta: dict, except_id: int | None = None):
        query = self.db.query(models.CatalogCurriculum).filter(
            func.lower(models.CatalogCurriculum.university) == meta["university"].lower(),
            func.lower(models.CatalogCurriculum.department) == meta["department"].lower(),
            func.lower(models.CatalogCurriculum.term) == meta["term"].lower(),
        )
        if except_id is not None:
            query = query.filter(models.CatalogCurriculum.id != except_id)
        if query.first() is not None:
            raise Conflict(
                f"{meta['university']} – {meta['department']} ({meta['term']}) already exists. "
                "Replace its file instead of adding it again.",
                [{"field": "term", "message": "This university, department and term already exist."}],
            )

    def _audit(self, admin: models.User | None, action: str, c: models.CatalogCurriculum, details: str):
        if admin is None:  # scripts/load_catalogs.py runs without an admin account
            return
        self.db.add(
            models.AdminAction(
                admin_id=admin.id,
                admin_email=admin.email,
                action=action,
                details=f"{c.university} – {c.department} ({c.term}): {details}",
            )
        )

    def _commit(self, failure: str):
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise Conflict("This university, department and term already exist.") from exc
        except SQLAlchemyError as exc:
            self.db.rollback()
            raise ServiceUnavailable(failure) from exc

    def create(self, admin: models.User | None, meta: dict, parsed: dict) -> tuple[models.CatalogCurriculum, dict]:
        self._ensure_unique(meta)
        content, removed = strip_personal_data(parsed)
        c = models.CatalogCurriculum(
            **meta,
            program=content["program"],
            content=json.dumps(content, ensure_ascii=False),
            course_count=len(content["courses"]),
            created_by=admin.id if admin else None,
        )
        self.db.add(c)
        self.db.flush()
        self._audit(admin, "create_catalog", c, f"{c.course_count} courses")
        self._commit("The department curriculum could not be saved. Please try again.")
        log.info("Catalog created id=%s courses=%s removed=%s", c.id, c.course_count, removed)
        return c, removed

    def replace(
        self, admin: models.User | None, catalog_id: int, parsed: dict, source: str | None = None
    ) -> tuple[models.CatalogCurriculum, dict]:
        """New file for an existing department curriculum. Students keep their copies until they select it
        again; `GET /curriculum/active` tells them a newer version exists."""
        c = self.get(catalog_id)
        content, removed = strip_personal_data(parsed)
        c.program = content["program"]
        c.content = json.dumps(content, ensure_ascii=False)
        c.course_count = len(content["courses"])
        if source is not None:
            c.source = source
        c.updated_at = utcnow()
        self._audit(admin, "replace_catalog", c, f"{c.course_count} courses")
        self._commit("The department curriculum could not be saved. Please try again.")
        log.info("Catalog replaced id=%s courses=%s removed=%s", c.id, c.course_count, removed)
        return c, removed

    def delete(self, admin: models.User | None, catalog_id: int) -> None:
        """Students who selected it keep their copy; it just no longer links to a department curriculum."""
        c = self.get(catalog_id)
        self._audit(admin, "delete_catalog", c, f"{c.course_count} courses")
        # Explicit, so it also works on SQLite where foreign keys (ON DELETE SET NULL) are off.
        self.db.query(models.CatalogSelection).filter_by(catalog_id=c.id).update(
            {models.CatalogSelection.catalog_id: None}, synchronize_session=False
        )
        self.db.delete(c)
        self._commit("The department curriculum could not be deleted. Please try again.")
        log.info("Catalog deleted id=%s", catalog_id)

    # ---------- students ----------

    def select(self, user: models.User, catalog_id: int) -> models.CurriculumUpload:
        """Copy the department curriculum into the student's active curriculum (the old one is superseded)."""
        c = self.get(catalog_id)
        data = json.loads(c.content)
        name = f"{c.university} – {c.department} ({c.term})"[:255]
        upload = cat.store_curriculum(self.db, user, name, "CATALOG", data, catalog=c)
        log.info("Catalog selected user=%s catalog=%s upload=%s", user.id, c.id, upload.id)
        return upload


def selection_info(db: Session, upload: models.CurriculumUpload) -> dict | None:
    """Where the active curriculum came from, for GET /curriculum/active. None for an uploaded file."""
    sel = db.get(models.CatalogSelection, upload.id)
    if sel is None:
        return None
    if sel.catalog is None:
        return {"id": None, "removed": True, "update_available": False}
    return {
        **summary(sel.catalog),
        "removed": False,
        "update_available": sel.catalog.updated_at > sel.catalog_version,
    }
