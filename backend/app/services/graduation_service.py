"""Graduation progress (beyond the SRS): what is done, planned and still missing for the degree.

Required courses come from the curriculum's optional "graduation.required" list (which may name courses of other
terms, with their own title and credits), else from its non-elective courses. A course counts as done with a
passing grade (DD or better, as for prerequisites). Electives are every other passed course of the curriculum;
their credits count towards "graduation.elective_credits". Credits of a course in neither list are unknown (null).
"""

import json

from sqlalchemy.orm import Session

from app import models
from app.services import catalogue_service as cat
from app.services import prerequisite_validator as pv


def progress(db: Session, user: models.User, plan: models.DraftPlan | None = None) -> dict:
    up = cat.require_active_upload(db, user.id)
    courses = {c.code: c for c in up.courses}
    grad = up.graduation
    if grad is not None and grad.required_codes is not None:
        listed = json.loads(grad.required_codes)
    else:
        listed = [{"code": code} for code, c in sorted(courses.items()) if not c.is_elective]
    required_codes = [item["code"] for item in listed]
    # Title/credits from the file's course if it has one, else from the required list's own entry.
    extra = {item["code"]: item for item in listed}

    history = pv.best_grades([(c.course_code, c.grade) for c in user.completed_courses])
    passed = {code for code, grade in history.items() if pv.meets(grade, pv.PASSING_GRADE)}
    planned = {e.section.course.code for e in plan.entries} if plan is not None else set()

    def credits_of(code: str) -> int | None:
        course = courses.get(code)
        if course is not None and course.credits is not None:
            return course.credits
        return extra.get(code, {}).get("credits")

    required = []
    for code in required_codes:
        if code in passed:
            status = "done"
        elif code in planned:
            status = "planned"
        elif code in history:
            status = "retake"  # taken but failed
        else:
            status = "remaining"
        course = courses.get(code)
        required.append(
            {
                "code": code,
                "title": course.title if course else extra[code].get("title"),
                "credits": credits_of(code),
                "status": status,
                "grade": history.get(code),
            }
        )

    required_set = set(required_codes)
    known = set(courses) | required_set  # courses whose credits we can know
    elective_done = sum(credits_of(c) or 0 for c in passed - required_set if c in courses)
    elective_planned = sum(credits_of(c) or 0 for c in planned - passed - required_set if c in courses)
    done_credits = sum(credits_of(c) or 0 for c in passed & known)
    planned_credits = sum(credits_of(c) or 0 for c in planned - passed if c in courses)

    elective_needed = grad.elective_credits if grad else None
    total = grad.total_credits if grad and grad.total_credits else None
    if total is None and all(r["credits"] is not None for r in required):
        total = sum(r["credits"] for r in required) + (elective_needed or 0)

    counts = {s: sum(1 for r in required if r["status"] == s) for s in ("done", "planned", "retake", "remaining")}
    return {
        "program": up.program,
        "plan_id": plan.id if plan is not None else None,
        "credits": {
            "done": done_credits,
            "planned": planned_credits,
            "total": total,
            "percent": min(100, round(100 * done_credits / total)) if total else None,
        },
        "required": {"courses": required, **counts},
        "electives": {
            "done": elective_done,
            "planned": elective_planned,
            "needed": elective_needed,
            "remaining": max(0, elective_needed - elective_done) if elective_needed is not None else None,
        },
        "complete": counts["done"] == len(required)
        and (elective_needed is None or elective_done >= elective_needed)
        and (total is None or done_credits >= total),
        "defined_in_file": grad is not None,
    }
