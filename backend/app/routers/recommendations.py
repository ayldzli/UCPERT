from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_student
from app.params import OptionalQueryId
from app.services import catalogue_service as cat
from app.services import elective_recommender as er
from app.services import plan_service as ps
from app.services import prerequisite_validator as pv

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


@router.get("/electives")
def electives(
    plan_id: OptionalQueryId = None,
    interests: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
    user=Depends(current_student),
):
    _, courses = cat.search_courses(db, user.id, electives_only=True, limit=1000)
    plan = ps.plan_sections(ps.get_plan(db, plan_id, user)) if plan_id else []
    # The interest filters the planner shows: the elective categories that exist in this curriculum (not a fixed list,
    # so a department's own elective groups work too).
    categories = sorted({c.category for c in courses if c.category}, key=str.lower)
    candidates = [
        er.ElectiveCandidate(
            code=c.code,
            title=c.title,
            category=c.category,
            credits=c.credits,
            prerequisites=[pv.Requirement(p.required_code, p.min_grade) for p in c.prerequisites],
            sections=[ps.to_section_info(s) for s in c.sections],
        )
        for c in courses
    ]
    try:
        suggestions = er.recommend(candidates, ps.history_of(user), plan, (interests or "").split(","), limit)
    except er.InsufficientData as e:
        return {"available": False, "message": str(e), "suggestions": [], "categories": categories}
    body = {"available": True, "suggestions": [s.to_dict() for s in suggestions], "categories": categories}
    if not suggestions:
        body["message"] = "No electives currently fit your prerequisites and timetable."
    return body
