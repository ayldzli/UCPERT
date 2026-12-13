"""PrerequisiteValidator (SRS FR-16, FR-17; SDD CD-3, SD-3).

Uses the Turkish university letter-grade scale (AA highest ... FF fail).
"""

from dataclasses import dataclass

GRADE_POINTS = {"AA": 4.0, "BA": 3.5, "BB": 3.0, "CB": 2.5, "CC": 2.0, "DC": 1.5, "DD": 1.0, "FD": 0.5, "FF": 0.0}
PASSING_GRADE = "DD"


@dataclass(frozen=True)
class Requirement:
    code: str
    min_grade: str = PASSING_GRADE


@dataclass
class UnmetPrerequisite:
    course_code: str
    required_code: str
    min_grade: str
    reason: str  # not_taken | grade_too_low
    actual_grade: str | None = None

    def to_dict(self) -> dict:
        if self.reason == "not_taken":
            msg = f"{self.course_code} requires {self.required_code}, which you have not completed."
        else:
            msg = (
                f"{self.course_code} requires {self.required_code} with at least {self.min_grade}; "
                f"your grade is {self.actual_grade}."
            )
        return {
            "course": self.course_code,
            "requires": self.required_code,
            "min_grade": self.min_grade,
            "reason": self.reason,
            "actual_grade": self.actual_grade,
            "message": msg,
        }


def meets(grade: str | None, min_grade: str) -> bool:
    if grade is None or grade not in GRADE_POINTS:
        return False
    floor = max(GRADE_POINTS.get(min_grade, 1.0), GRADE_POINTS[PASSING_GRADE])
    return GRADE_POINTS[grade] >= floor


def check_course(course_code: str, requirements: list[Requirement], history: dict[str, str]) -> list[UnmetPrerequisite]:
    """history maps course code -> best letter grade obtained."""
    unmet = []
    for req in requirements:
        grade = history.get(req.code)
        if grade is None:
            unmet.append(UnmetPrerequisite(course_code, req.code, req.min_grade, "not_taken"))
        elif not meets(grade, req.min_grade):
            unmet.append(UnmetPrerequisite(course_code, req.code, req.min_grade, "grade_too_low", grade))
    return unmet


def is_satisfied(requirements: list[Requirement], history: dict[str, str]) -> bool:
    return not check_course("", requirements, history)


def unmet_warnings(planned: dict[str, list[Requirement]], history: dict[str, str]) -> list[UnmetPrerequisite]:
    """planned maps each planned course code to its prerequisite rules."""
    warnings = []
    for code in sorted(planned):
        warnings.extend(check_course(code, planned[code], history))
    return warnings


def best_grades(records: list[tuple[str, str]]) -> dict[str, str]:
    """Collapse repeated attempts to the best grade per course."""
    best: dict[str, str] = {}
    for code, grade in records:
        if code not in best or GRADE_POINTS.get(grade, -1) > GRADE_POINTS.get(best[code], -1):
            best[code] = grade
    return best
