import re
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query, Response
from pydantic import Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_student
from app.params import BodyId, InputModel, PathId
from app.services import calendar_export
from app.services import catalogue_service as cat
from app.services import conflict_engine as ce
from app.services import plan_service as ps
from app.services.errors import Conflict, ValidationFailed

router = APIRouter(prefix="/plans", tags=["plans"])


class PlanIn(InputModel):
    semester: str = Field(min_length=1, max_length=30)


class AddSectionIn(InputModel):
    section_id: BodyId
    force: bool = False  # add even if it overlaps (plan moves to "has_conflicts")


@router.get("")
def list_plans(db: Session = Depends(get_db), user=Depends(current_student)):
    return [
        {
            "id": p.id,
            "semester": p.semester,
            "status": p.status,
            "course_count": len(p.entries),
            "advisor_comment": p.advisor_comment,
            "outdated": any(ps.is_outdated(e.section) for e in p.entries),
        }
        for p in ps.list_plans(db, user)
    ]


@router.post("", status_code=201)
def create(body: PlanIn, db: Session = Depends(get_db), user=Depends(current_student)):
    plan = ps.create_plan(db, user, body.semester)
    return {"id": plan.id, "semester": plan.semester, "status": plan.status}


@router.patch("/{plan_id}")
def rename(plan_id: PathId, body: PlanIn, db: Session = Depends(get_db), user=Depends(current_student)):
    plan = ps.rename_plan(db, user, plan_id, body.semester)
    return {"id": plan.id, "semester": plan.semester, "status": plan.status}


@router.delete("/{plan_id}", status_code=204)
def delete(plan_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    ps.delete_plan(db, user, plan_id)
    return Response(status_code=204)


def _next_monday() -> date:
    today = date.today()
    return today + timedelta(days=(7 - today.weekday()) % 7 or 7)


@router.get("/{plan_id}/calendar.ics")
def calendar(
    plan_id: PathId,
    start: date | None = Query(default=None, description="First day of classes (YYYY-MM-DD); default: next Monday"),
    weeks: int = Query(default=14, ge=1, le=30, description="How many weeks the classes repeat"),
    db: Session = Depends(get_db),
    user=Depends(current_student),
):
    """The plan as an iCalendar file for Google/Apple/Outlook calendar (beyond the SRS)."""
    plan = ps.get_plan(db, plan_id, user)
    result = ce.detect_conflicts(ps.plan_sections(plan))
    clashing = {c.section_a.section_id for c in result.conflicts} | {c.section_b.section_id for c in result.conflicts}
    body = calendar_export.build_ics(plan, start or _next_monday(), weeks, clashing)
    slug = re.sub(r"[^A-Za-z0-9]+", "-", plan.semester).strip("-").lower() or "plan"
    return Response(
        content=body,
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="ucpert-{slug}.ics"'},
    )


TIME_RE = r"^([01]\d|2[0-3]):[0-5]\d$"
DAYS = {"MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"}


class GenerateIn(InputModel):
    courses: list[str] = Field(min_length=1, max_length=12)
    earliest_start: str | None = Field(default=None, pattern=TIME_RE)  # "10:00": no class before
    latest_end: str | None = Field(default=None, pattern=TIME_RE)  # "17:00": no class after
    free_days: list[str] = Field(default_factory=list, max_length=7)
    include_full: bool = False
    max_results: int = Field(default=5, ge=1, le=10)


@router.post("/{plan_id}/generate")
def generate(plan_id: PathId, body: GenerateIn, db: Session = Depends(get_db), user=Depends(current_student)):
    """Timetables without overlaps for these courses (beyond the SRS). Preferences rank the results; they never
    remove one. Nothing is saved – apply a result with PUT /plans/{id}/sections."""
    from app.services import timetable_generator as tg

    days = {d.strip().upper() for d in body.free_days}
    unknown = sorted(days - DAYS)
    if unknown:
        raise ValidationFailed(
            "Unknown day.", [{"field": "free_days", "message": f"Use MON–SUN, not {', '.join(unknown)}."}]
        )
    prefs = tg.Preferences(
        earliest_start=ce.to_minutes(body.earliest_start) if body.earliest_start else None,
        latest_end=ce.to_minutes(body.latest_end) if body.latest_end else None,
        free_days=frozenset(days),
        include_full=body.include_full,
    )
    return ps.generate_timetables(db, user, plan_id, body.courses, prefs, body.max_results)


class ReplaceSectionsIn(InputModel):
    section_ids: list[int] = Field(max_length=30)


@router.put("/{plan_id}/sections")
def replace_sections(
    plan_id: PathId, body: ReplaceSectionsIn, db: Session = Depends(get_db), user=Depends(current_student)
):
    """Set the plan to exactly these sections, in one transaction (beyond the SRS)."""
    plan, conflicts = ps.replace_sections(db, user, plan_id, body.section_ids)
    return {"plan": ps.timetable(plan), "conflicts": conflicts}


@router.get("/{plan_id}")
def get(plan_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    return ps.timetable(ps.get_plan(db, plan_id, user))


@router.post("/{plan_id}/sections", status_code=201)
def add_section(plan_id: PathId, body: AddSectionIn, db: Session = Depends(get_db), user=Depends(current_student)):
    plan, conflicts = ps.add_section(db, user, plan_id, body.section_id, body.force)
    return {"plan": ps.timetable(plan), "conflicts": conflicts}


@router.delete("/{plan_id}/sections/{section_id}", status_code=204)
def remove_section(plan_id: PathId, section_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    ps.remove_section(db, user, plan_id, section_id)
    return Response(status_code=204)


@router.get("/{plan_id}/conflicts")
def conflicts(plan_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    return ps.conflict_report(ps.get_plan(db, plan_id, user))


@router.get("/{plan_id}/sections/{section_id}/alternatives")
def alternatives(plan_id: PathId, section_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    plan = ps.get_plan(db, plan_id, user)
    planned = next((e.section for e in plan.entries if e.section_id == section_id), None)
    if planned is not None and ps.is_outdated(planned):  # BUG-23: was a confusing 404
        raise Conflict(
            f"{planned.course.code}-{planned.section_code} comes from a curriculum you have replaced. "
            "Remove it and add the course again from your current curriculum."
        )
    section = cat.get_section(db, user.id, section_id)
    target = ps.to_section_info(section)
    alts = ce.find_alternatives(
        target, ps.plan_sections(plan), [ps.to_section_info(s) for s in section.course.sections]
    )
    body = {"section_id": section_id, "alternatives": [ps.alt_to_dict(a) for a in alts]}
    if not alts:
        body["message"] = f"No other section of {section.course.code} fits your current plan."
    return body


@router.get("/{plan_id}/prerequisites")
def prerequisites(plan_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    plan = ps.get_plan(db, plan_id, user)
    warnings = ps.prerequisite_warnings(plan, user)
    return {"plan_id": plan_id, "all_met": not warnings, "warnings": warnings}
