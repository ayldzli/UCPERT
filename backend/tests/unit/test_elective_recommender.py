"""Unit tests – ElectiveRecommender (FR-18, US-15)."""

import pytest

from app.services.conflict_engine import SectionInfo, Slot
from app.services.elective_recommender import ElectiveCandidate, InsufficientData, recommend
from app.services.prerequisite_validator import Requirement

pytestmark = pytest.mark.unit


def section(sid, code, *slots, seats=20):
    return SectionInfo(sid, code, "01", [Slot.of(*s) for s in slots], seats=seats)


def elective(code, category, prereqs=(), slots=(("FRI", "13:00", "15:50"),), seats=20, sid=None):
    return ElectiveCandidate(
        code=code,
        title=f"{code} title",
        category=category,
        credits=3,
        prerequisites=[Requirement(p) for p in prereqs],
        sections=[section(sid or hash(code) % 10000, code, *slots, seats=seats)] if slots else [],
    )


HISTORY = {"CS101": "BB", "CS112": "DD", "MATH121": "CC"}


def test_insufficient_data_when_no_electives():
    with pytest.raises(InsufficientData):
        recommend([], HISTORY, [])


def test_excludes_completed_unmet_prereq_clashing_and_full_courses():
    # Arrange
    plan = [section(1, "MATH221", ("TUE", "10:00", "11:00"))]
    candidates = [
        elective("CS318", "ai", prereqs=["CS112"]),  # eligible
        elective("CS341", "ai", prereqs=["CS201"], sid=11),  # prereq unmet
        elective("PSY101", "social", slots=[("TUE", "10:30", "11:45")], sid=12),  # clashes
        elective("ART105", "arts", seats=0, sid=13),  # full
        elective("CS101", "core", sid=14),  # already passed
    ]
    # Act
    codes = [s.code for s in recommend(candidates, HISTORY, plan)]
    # Assert
    assert codes == ["CS318"]


def test_ranks_interest_matches_first_and_explains_why():
    candidates = [
        elective("ECON101", "social", sid=21),
        elective("CS315", "software", prereqs=["CS101"], slots=[("THU", "15:00", "17:50")], sid=22),
        elective("CS318", "ai", prereqs=["CS112"], slots=[("MON", "15:00", "16:00")], sid=23),
    ]
    result = recommend(candidates, HISTORY, [], interests=["AI"])
    assert result[0].code == "CS318"
    assert result[0].score == 3 + 2 + 1
    assert "Matches your interest in ai." in result[0].reasons
    assert "Builds on a course you have completed." in result[0].reasons
    assert result[-1].code == "ECON101"  # no interest match, no prerequisite link


def test_course_already_in_plan_is_not_suggested():
    plan = [section(31, "CS318", ("FRI", "13:00", "15:50"))]
    result = recommend([elective("CS318", "ai", prereqs=["CS112"], sid=31)], HISTORY, plan)
    assert result == []


def test_course_without_published_times_is_still_suggested_with_note():
    result = recommend([elective("HIST120", "social", slots=())], HISTORY, [])
    assert result[0].code == "HIST120"
    assert "Meeting times not published yet." in result[0].reasons


def test_failed_course_can_be_suggested_again():
    result = recommend([elective("CS318", "ai")], {"CS318": "FF"}, [])
    assert [s.code for s in result] == ["CS318"]


def test_limit_is_respected():
    candidates = [
        elective(f"EL{i:03d}", "social", slots=[("MON", f"{8 + i:02d}:00", f"{8 + i:02d}:50")], sid=100 + i)
        for i in range(8)
    ]
    assert len(recommend(candidates, {}, [], limit=3)) == 3


def test_suggestion_includes_section_ids_matching_section_codes():
    # Arrange – one elective with a fitting section (id 41) and a full section (id 42)
    open_sec = section(41, "CS318", ("FRI", "13:00", "15:50"))
    full_sec = SectionInfo(42, "CS318", "02", [Slot.of("MON", "08:00", "08:50")], seats=0)
    candidate = ElectiveCandidate("CS318", "Logic Programming", "ai", 3, [Requirement("CS112")], [open_sec, full_sec])
    # Act
    result = recommend([candidate], HISTORY, [])
    # Assert – ids line up with the codes, and the full section is in neither list
    assert result[0].fitting_sections == ["01"]
    assert result[0].fitting_section_ids == [41]
