"""DraftPlan operations (SRS FR-10..FR-17; SDD CD-3, SD-2, SM-1).

Converts ORM rows into conflict-engine dataclasses and keeps the plan state machine up to date.
"""

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app import models
from app.services import catalogue_service as cat
from app.services import conflict_engine as ce
from app.services import prerequisite_validator as pv
from app.services.errors import Conflict, Forbidden, NotFound, ServiceUnavailable, ValidationFailed


def to_section_info(s: models.CourseSection) -> ce.SectionInfo:
    return ce.SectionInfo(
        section_id=s.id,
        course_code=s.course.code,
        section_code=s.section_code,
        title=s.course.title,
        seats=s.available_seats,
        slots=[ce.Slot.of(m.day_of_week, m.start_time, m.end_time) for m in s.meetings],
    )


def get_plan(db: Session, plan_id: int, user: models.User) -> models.DraftPlan:
    plan = (
        db.query(models.DraftPlan)
        .filter_by(id=plan_id)
        .options(
            selectinload(models.DraftPlan.entries)
            .selectinload(models.PlannedSection.section)
            .selectinload(models.CourseSection.meetings),
            selectinload(models.DraftPlan.entries)
            .selectinload(models.PlannedSection.section)
            .selectinload(models.CourseSection.course)
            .selectinload(models.Course.upload),
        )
        .first()
    )
    if plan is None:
        raise NotFound("Plan not found.")
    if plan.owner_id != user.id:
        raise Forbidden("You do not have access to this plan.")  # FR-04, NFR-SEC-02
    return plan


def is_outdated(section: models.CourseSection) -> bool:
    """True if the section comes from a curriculum the student has since replaced (BUG-23)."""
    return section.course.upload.status != "active"


OUTDATED_MESSAGE = (
    "Some courses in this plan come from a curriculum you have replaced. Remove them and add them again "
    "from your current curriculum."
)


def plan_sections(plan: models.DraftPlan) -> list[ce.SectionInfo]:
    return [to_section_info(e.section) for e in plan.entries]


def refresh_status(plan: models.DraftPlan):
    """SM-1: Empty -> Valid Draft <-> Has Conflicts. Editing a shared/reviewed plan returns it to draft."""
    infos = plan_sections(plan)
    if not infos:
        plan.status = "empty"
    elif ce.detect_conflicts(infos).conflicts:
        plan.status = "has_conflicts"
    else:
        plan.status = "valid_draft"


def list_plans(db: Session, user: models.User) -> list[models.DraftPlan]:
    """The student's own plans, newest first (entries pre-loaded so counting them costs no extra queries)."""
    return (
        db.query(models.DraftPlan)
        .filter(models.DraftPlan.owner_id == user.id)
        .options(
            selectinload(models.DraftPlan.entries)
            .selectinload(models.PlannedSection.section)
            .selectinload(models.CourseSection.course)
            .selectinload(models.Course.upload)
        )
        .order_by(models.DraftPlan.id.desc())
        .all()
    )


def _ensure_unique_semester(db: Session, user: models.User, semester: str, except_plan_id: int | None = None):
    """One plan per semester name (case-insensitive), so the plan picker never shows the same name twice."""
    query = db.query(models.DraftPlan).filter(
        models.DraftPlan.owner_id == user.id, func.lower(models.DraftPlan.semester) == semester.lower()
    )
    if except_plan_id is not None:
        query = query.filter(models.DraftPlan.id != except_plan_id)
    if query.first() is not None:
        raise Conflict(
            f"You already have a plan called {semester}.",
            [{"field": "semester", "message": "Choose another name, or open the existing plan."}],
        )


def create_plan(db: Session, user: models.User, semester: str) -> models.DraftPlan:
    if not semester or not semester.strip():  # BUG-07
        raise ValidationFailed(
            "Semester is required.", [{"field": "semester", "message": "Enter a semester, e.g. Fall 2026."}]
        )
    _ensure_unique_semester(db, user, semester.strip())
    plan = models.DraftPlan(owner_id=user.id, semester=semester.strip(), status="empty")
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return plan


def rename_plan(db: Session, user: models.User, plan_id: int, semester: str) -> models.DraftPlan:
    """Change a plan's semester name (beyond the SRS). Sharing and status are kept."""
    if not semester or not semester.strip():
        raise ValidationFailed(
            "Semester is required.", [{"field": "semester", "message": "Enter a semester, e.g. Fall 2026."}]
        )
    plan = get_plan(db, plan_id, user)
    _ensure_unique_semester(db, user, semester.strip(), except_plan_id=plan.id)
    plan.semester = semester.strip()
    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable("Could not rename the plan. Please try again.") from exc
    return plan


def delete_plan(db: Session, user: models.User, plan_id: int) -> None:
    """Delete a plan with its planned sections and share links (beyond the SRS). Cannot be undone."""
    plan = get_plan(db, plan_id, user)
    try:
        # Share links first: done explicitly so it also works on SQLite, where foreign keys are off.
        db.query(models.SharePermission).filter_by(plan_id=plan.id).delete(synchronize_session=False)
        db.delete(plan)  # cascades to the planned sections
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable("Could not delete the plan. Nothing was changed.") from exc


def add_section(db: Session, user: models.User, plan_id: int, section_id: int, force: bool = False):
    plan = get_plan(db, plan_id, user)
    section = cat.get_section(db, user.id, section_id)
    current = plan_sections(plan)
    if any(s.section_id == section_id for s in current):
        raise Conflict(f"{section.course.code}-{section.section_code} is already in your plan.")
    same_course = [s for s in current if s.course_code == section.course.code]
    if same_course:
        raise Conflict(
            f"{section.course.code} is already in your plan as section "
            f"{same_course[0].section_code}. Remove it first to switch sections."
        )

    new = to_section_info(section)
    clashes = [c for other in current for c in ce.conflicts_between(new, other)]
    if clashes and not force:
        siblings = [to_section_info(s) for s in section.course.sections]
        alts = ce.find_alternatives(new, current, siblings)
        raise Conflict(
            "This section overlaps with your plan.",
            {
                "conflicts": [c.to_dict() for c in clashes],
                "alternatives": [alt_to_dict(a) for a in alts],
            },
        )
    try:
        plan.entries.append(models.PlannedSection(section_id=section.id, section=section))
        refresh_status(plan)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise Conflict("This section is already in your plan.") from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable("Could not update the plan. Your saved plan is unchanged.") from exc
    return plan, [c.to_dict() for c in clashes]


def remove_section(db: Session, user: models.User, plan_id: int, section_id: int):
    plan = get_plan(db, plan_id, user)
    entry = next((e for e in plan.entries if e.section_id == section_id), None)
    if entry is None:
        raise NotFound("That section is not in this plan.")
    plan.entries.remove(entry)
    refresh_status(plan)
    db.commit()
    return plan


def alt_to_dict(a: ce.SectionInfo) -> dict:
    return {
        "section_id": a.section_id,
        "course": a.course_code,
        "section": a.section_code,
        "available_seats": a.seats,
        "meetings": [{"day": s.day, "start": ce.fmt(s.start), "end": ce.fmt(s.end)} for s in a.slots],
    }


def conflict_report(plan: models.DraftPlan) -> dict:
    result = ce.detect_conflicts(plan_sections(plan))
    return {
        "plan_id": plan.id,
        "conflict_free": result.is_conflict_free,
        "conflicts": [c.to_dict() for c in result.conflicts],
        "time_unavailable": [
            {
                "section_id": s.section_id,
                "course": s.course_code,
                "section": s.section_code,
                "message": f"{s.label} has no meeting times; it cannot be checked for conflicts.",
            }
            for s in result.time_unavailable
        ],
    }


def timetable(plan: models.DraftPlan) -> dict:
    infos = plan_sections(plan)
    result = ce.detect_conflicts(infos)
    clashing = {c.section_a.section_id for c in result.conflicts} | {c.section_b.section_id for c in result.conflicts}
    days: dict[str, list] = {d: [] for d in ce.DAY_ORDER}
    credits = 0
    outdated = []
    for e in plan.entries:
        s = e.section
        credits += s.course.credits or 0
        if is_outdated(s):
            outdated.append(s.id)
        for m in s.meetings:
            days[m.day_of_week].append(
                {
                    "section_id": s.id,
                    "course": s.course.code,
                    "title": s.course.title,
                    "section": s.section_code,
                    "start": m.start_time,
                    "end": m.end_time,
                    "location": m.location,
                    "conflict": s.id in clashing,
                    "outdated": s.id in outdated,
                }
            )
    for d in days:
        days[d].sort(key=lambda x: x["start"])
    body = {
        "plan_id": plan.id,
        "semester": plan.semester,
        "status": plan.status,
        "advisor_comment": plan.advisor_comment,  # BUG-18: the student can now read the advisor's review
        "total_credits": credits,
        "course_count": len(plan.entries),
        "days": {d: v for d, v in days.items() if v or d in ("MON", "TUE", "WED", "THU", "FRI")},
        "time_unavailable": [s.label for s in result.time_unavailable],
        "outdated_section_ids": outdated,
    }
    if outdated:
        body["message"] = OUTDATED_MESSAGE
    return body


def history_of(user: models.User) -> dict[str, str]:
    return pv.best_grades([(c.course_code, c.grade) for c in user.completed_courses])


def prerequisite_warnings(plan: models.DraftPlan, user: models.User) -> list[dict]:
    planned = {
        e.section.course.code: [pv.Requirement(p.required_code, p.min_grade) for p in e.section.course.prerequisites]
        for e in plan.entries
    }
    return [w.to_dict() for w in pv.unmet_warnings(planned, history_of(user))]


# ---------- timetable generator and replacing all sections (beyond the SRS) ----------


def _norm(code: str) -> str:
    return code.strip().upper().replace(" ", "")


def _section_out(s: ce.SectionInfo) -> dict:
    return {
        "section_id": s.section_id,
        "course": s.course_code,
        "title": s.title,
        "section": s.section_code,
        "seats": s.seats,
        "meetings": [
            {"day": sl.day, "start": ce.fmt(sl.start), "end": ce.fmt(sl.end)}
            for sl in sorted(s.slots, key=lambda x: (ce.DAY_ORDER.get(x.day, 9), x.start))
        ],
    }


def generate_timetables(
    db: Session, user: models.User, plan_id: int, codes: list[str], prefs, max_results: int
) -> dict:
    """Section combinations without overlaps for the requested courses of the active curriculum."""
    from app.services import timetable_generator as tg

    get_plan(db, plan_id, user)  # ownership check: the results are for this plan
    up = cat.require_active_upload(db, user.id)
    by_code = {_norm(c.code): c for c in up.courses}
    errors, courses = [], {}
    for i, raw in enumerate(codes):
        code = _norm(raw)
        if code in courses:
            errors.append({"field": f"courses[{i}]", "message": f"{code} is listed twice."})
        elif code not in by_code:
            errors.append({"field": f"courses[{i}]", "message": f"{code} is not in your curriculum."})
        else:
            course = by_code[code]
            courses[course.code] = [to_section_info(s) for s in course.sections]
    if errors:
        raise ValidationFailed("Some courses cannot be planned.", errors)
    result = tg.generate(courses, prefs, max_results=max_results)
    return {
        "results": [
            {
                "section_ids": [s.section_id for s in o.sections],
                "sections": [_section_out(s) for s in o.sections],
                "days_on_campus": o.days_on_campus,
                "gap_minutes": o.gap_minutes,
                "violations": o.violations,
            }
            for o in result.options
        ],
        "problems": result.problems,
        "explored": result.explored,
        "truncated": result.truncated,
    }


def replace_sections(db: Session, user: models.User, plan_id: int, section_ids: list[int]):
    """Set the plan to exactly these sections in one transaction (e.g. a generated timetable). One section per
    course; overlaps are allowed – the response lists them – because this is the student's explicit choice."""
    plan = get_plan(db, plan_id, user)
    sections = [cat.get_section(db, user.id, sid) for sid in dict.fromkeys(section_ids)]
    seen: dict[str, str] = {}
    errors = []
    for i, s in enumerate(sections):
        if s.course.code in seen:
            both = f"sections {seen[s.course.code]} and {s.section_code}"
            errors.append({"field": f"section_ids[{i}]", "message": f"{s.course.code} is listed twice ({both})."})
        seen[s.course.code] = s.section_code
    if errors:
        raise ValidationFailed("Choose one section per course.", errors)
    try:
        plan.entries.clear()
        db.flush()  # delete the old rows first, so re-adding a section does not hit the unique rule
        for s in sections:
            plan.entries.append(models.PlannedSection(section_id=s.id, section=s))
        refresh_status(plan)
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable("Could not update the plan. Your saved plan is unchanged.") from exc
    clashes = ce.detect_conflicts(plan_sections(plan)).conflicts
    return plan, [c.to_dict() for c in clashes]
