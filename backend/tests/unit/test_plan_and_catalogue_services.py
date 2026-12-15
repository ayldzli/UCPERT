"""Unit tests – DraftPlan state machine and catalogue storage error handling (SM-1, NFR-REL-04).

Database sessions are replaced with MagicMock so failure paths can be forced.
"""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from sqlalchemy.exc import OperationalError

from app.services import catalogue_service as cat
from app.services import plan_service as ps
from app.services.errors import Forbidden, NotFound, ServiceUnavailable

pytestmark = pytest.mark.unit


def orm_section(sid, code, section, meetings, credits=3, upload_status="active"):
    course = SimpleNamespace(
        code=code, title=code, credits=credits, prerequisites=[], upload=SimpleNamespace(status=upload_status)
    )
    return SimpleNamespace(
        id=sid,
        course=course,
        section_code=section,
        available_seats=10,
        meetings=[SimpleNamespace(day_of_week=d, start_time=s, end_time=e, location=None) for d, s, e in meetings],
    )


def plan_with(*sections):
    return SimpleNamespace(
        id=1,
        semester="Fall 2026",
        status="empty",
        advisor_comment=None,
        entries=[SimpleNamespace(section=s) for s in sections],
    )


def test_status_empty_valid_and_conflict_transitions():
    # Empty
    plan = plan_with()
    ps.refresh_status(plan)
    assert plan.status == "empty"
    # Empty -> Valid Draft
    math = orm_section(1, "MATH221", "01", [("TUE", "10:00", "11:00")])
    plan.entries.append(SimpleNamespace(section=math))
    ps.refresh_status(plan)
    assert plan.status == "valid_draft"
    # Valid Draft -> Has Conflicts
    psy = orm_section(2, "PSY101", "01", [("TUE", "10:30", "11:45")])
    plan.entries.append(SimpleNamespace(section=psy))
    ps.refresh_status(plan)
    assert plan.status == "has_conflicts"
    # Has Conflicts -> Valid Draft (resolve/remove)
    plan.entries.pop()
    ps.refresh_status(plan)
    assert plan.status == "valid_draft"


def test_timetable_groups_by_day_flags_conflicts_and_sums_credits():
    math = orm_section(1, "MATH221", "01", [("TUE", "10:00", "11:00"), ("THU", "10:00", "11:00")], credits=4)
    psy = orm_section(2, "PSY101", "01", [("TUE", "10:30", "11:45")])
    cs = orm_section(3, "CS201", "01", [("MON", "09:00", "09:50")], credits=4)
    hist = orm_section(4, "HIST120", "01", [])
    tt = ps.timetable(plan_with(math, psy, cs, hist))
    assert tt["total_credits"] == 14 and tt["course_count"] == 4
    assert [e["course"] for e in tt["days"]["TUE"]] == ["MATH221", "PSY101"]
    assert all(e["conflict"] for e in tt["days"]["TUE"])
    assert tt["days"]["MON"][0]["conflict"] is False
    assert tt["time_unavailable"] == ["HIST120-01"]


def test_get_plan_denies_other_students():
    db = MagicMock()
    db.query.return_value.filter_by.return_value.options.return_value.first.return_value = SimpleNamespace(
        id=5, owner_id=99
    )
    with pytest.raises(Forbidden):
        ps.get_plan(db, 5, SimpleNamespace(id=1))


def test_get_plan_not_found():
    db = MagicMock()
    db.query.return_value.filter_by.return_value.options.return_value.first.return_value = None
    with pytest.raises(NotFound):
        ps.get_plan(db, 5, SimpleNamespace(id=1))


def test_store_curriculum_rolls_back_on_database_error():
    # Arrange – commit fails half-way
    db = MagicMock()
    db.query.return_value.filter_by.return_value = []
    db.commit.side_effect = OperationalError("COMMIT", {}, Exception("disk full"))
    user = SimpleNamespace(id=1, completed_courses=[])
    data = {
        "program": "CE",
        "completed_courses": [],
        "courses": [
            {
                "code": "CS201",
                "title": "DS",
                "credits": 4,
                "is_elective": False,
                "category": None,
                "prerequisites": [],
                "sections": [],
            }
        ],
    }
    # Act / Assert
    with pytest.raises(ServiceUnavailable, match="previous data is unchanged"):
        cat.store_curriculum(db, user, "c.json", "JSON", data)
    db.rollback.assert_called_once()


def test_require_active_upload_without_curriculum():
    db = MagicMock()
    db.query.return_value.filter_by.return_value.order_by.return_value.first.return_value = None
    with pytest.raises(NotFound, match="No curriculum uploaded yet"):
        cat.require_active_upload(db, 1)
