"""Unit tests – PrerequisiteValidator (FR-16, FR-17, NFR-MAI-03)."""

import pytest

from app.services.prerequisite_validator import (
    Requirement,
    best_grades,
    check_course,
    is_satisfied,
    meets,
    unmet_warnings,
)

pytestmark = pytest.mark.unit


@pytest.mark.parametrize(
    "grade, minimum, expected",
    [
        ("AA", "DD", True),
        ("DD", "DD", True),
        ("FD", "DD", False),  # FD is a fail
        ("FF", "DD", False),
        ("CC", "CB", False),  # below a stricter minimum
        ("CB", "CB", True),
        ("BB", "FF", True),  # a 'FF' minimum still requires a pass
        ("FF", "FF", False),
        (None, "DD", False),
        ("XX", "DD", False),  # unknown grade
    ],
)
def test_meets_grade_scale(grade, minimum, expected):
    assert meets(grade, minimum) is expected


def test_all_prerequisites_met():
    reqs = [Requirement("CS201"), Requirement("MATH221", "CC")]
    assert check_course("CS341", reqs, {"CS201": "BA", "MATH221": "CC"}) == []
    assert is_satisfied(reqs, {"CS201": "BA", "MATH221": "CC"})


def test_reports_course_not_taken():
    # Arrange
    reqs = [Requirement("CS201")]
    # Act
    unmet = check_course("CS341", reqs, {"CS101": "AA"})
    # Assert
    assert len(unmet) == 1
    w = unmet[0].to_dict()
    assert w["reason"] == "not_taken"
    assert w["requires"] == "CS201"
    assert "CS341 requires CS201" in w["message"]


def test_reports_grade_below_minimum_with_actual_grade():
    unmet = check_course("CS341", [Requirement("MATH221", "CC")], {"MATH221": "DD"})
    assert unmet[0].reason == "grade_too_low"
    assert unmet[0].actual_grade == "DD"
    assert "at least CC" in unmet[0].to_dict()["message"]


def test_no_prerequisites_means_always_satisfied():
    assert is_satisfied([], {})


def test_unmet_warnings_across_plan_sorted_by_course():
    planned = {"CS341": [Requirement("CS201"), Requirement("MATH221")], "CS201": [Requirement("CS101")], "ENG210": []}
    warnings = unmet_warnings(planned, {"CS101": "BB", "MATH221": "FF"})
    assert [(w.course_code, w.required_code, w.reason) for w in warnings] == [
        ("CS341", "CS201", "not_taken"),
        ("CS341", "MATH221", "grade_too_low"),
    ]


def test_best_grades_keeps_highest_attempt():
    assert best_grades([("MATH121", "FF"), ("MATH121", "CB"), ("MATH121", "DD"), ("CS101", "AA")]) == {
        "MATH121": "CB",
        "CS101": "AA",
    }
