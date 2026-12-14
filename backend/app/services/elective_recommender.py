"""ElectiveRecommender – rule-based suggestions (SRS FR-18, US-15; SDD SD-3, AD-3).

Flow (AD-3): load curriculum & history -> filter uncompleted elective pool ->
verify prerequisites & time fit -> rank and return with human-readable reasons.
"""

from dataclasses import dataclass, field

from app.services import conflict_engine as ce
from app.services import prerequisite_validator as pv


@dataclass
class ElectiveCandidate:
    code: str
    title: str
    category: str | None
    credits: int | None
    prerequisites: list[pv.Requirement] = field(default_factory=list)
    sections: list[ce.SectionInfo] = field(default_factory=list)


@dataclass
class Suggestion:
    code: str
    title: str
    category: str | None
    credits: int | None
    score: int
    reasons: list[str]
    fitting_sections: list[str]
    fitting_section_ids: list[int]  # same order as fitting_sections; post one to /plans/{id}/sections

    def to_dict(self) -> dict:
        return self.__dict__.copy()


class InsufficientData(Exception):
    pass


def recommend(
    candidates: list[ElectiveCandidate],
    history: dict[str, str],
    plan: list[ce.SectionInfo],
    interests: list[str] | None = None,
    limit: int = 5,
) -> list[Suggestion]:
    if not candidates:
        raise InsufficientData("No elective courses are defined in your curriculum.")
    interests = {i.strip().lower() for i in (interests or []) if i.strip()}
    planned_codes = {s.course_code for s in plan}
    completed_categories = {}
    by_code = {c.code: c for c in candidates}
    for code in history:
        cat = by_code.get(code).category if code in by_code else None
        if cat:
            completed_categories[cat.lower()] = completed_categories.get(cat.lower(), 0) + 1

    out = []
    for c in candidates:
        if c.code in planned_codes:
            continue
        if c.code in history and pv.meets(history[c.code], pv.PASSING_GRADE):
            continue
        if not pv.is_satisfied(c.prerequisites, history):
            continue
        fitting = [s for s in c.sections if (s.seats is None or s.seats > 0) and ce.fits(s, plan)]
        if c.sections and not fitting:
            continue  # every section clashes with the plan or is full

        score, reasons = 0, []
        cat = (c.category or "").lower()
        if cat and cat in interests:
            score += 3
            reasons.append(f"Matches your interest in {c.category}.")
        if any(r.code in history for r in c.prerequisites):
            score += 2
            reasons.append("Builds on a course you have completed.")
        if cat and completed_categories.get(cat):
            score += 1
            reasons.append(f"You have already taken {c.category} electives.")
        if fitting:
            score += 1
            reasons.append("Fits your current timetable.")
        else:
            reasons.append("Meeting times not published yet.")
        out.append(
            Suggestion(
                c.code,
                c.title,
                c.category,
                c.credits,
                score,
                reasons,
                [s.section_code for s in fitting],
                [s.section_id for s in fitting],
            )
        )

    out.sort(key=lambda s: (-s.score, s.code))
    return out[:limit]
