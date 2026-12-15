from fastapi import APIRouter, Depends, Response
from pydantic import Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_student
from app.params import BodyId, InputModel, PathId
from app.services import catalogue_service as cat
from app.services import conflict_engine as ce
from app.services import plan_service as ps
from app.services.errors import Conflict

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
