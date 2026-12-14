"""Conflict Engine (SRS FR-13..FR-15, NFR-REL-01; SDD CD-3, SD-2, AD-2).

Pure functions over small dataclasses: no database access, so they are fast (<200 ms target)
and easy to unit test. Routers convert ORM rows into these dataclasses.
"""

from dataclasses import dataclass, field
from itertools import combinations

DAY_ORDER = {d: i for i, d in enumerate(("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"))}


def to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def fmt(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


@dataclass(frozen=True)
class Slot:
    day: str
    start: int  # minutes since midnight
    end: int

    @classmethod
    def of(cls, day: str, start: str, end: str) -> "Slot":
        return cls(day.upper(), to_minutes(start), to_minutes(end))

    def overlaps_with(self, other: "Slot") -> bool:
        # Half-open intervals: a class ending 10:00 does not clash with one starting 10:00.
        return self.day == other.day and self.start < other.end and other.start < self.end

    def overlap(self, other: "Slot") -> tuple[int, int] | None:
        if not self.overlaps_with(other):
            return None
        return max(self.start, other.start), min(self.end, other.end)


@dataclass
class SectionInfo:
    section_id: int
    course_code: str
    section_code: str
    slots: list[Slot] = field(default_factory=list)
    title: str = ""
    seats: int | None = None

    @property
    def label(self) -> str:
        return f"{self.course_code}-{self.section_code}"

    def has_meeting_times(self) -> bool:
        return bool(self.slots)


@dataclass
class ConflictItem:
    section_a: SectionInfo
    section_b: SectionInfo
    day: str
    start: int
    end: int

    def to_dict(self) -> dict:
        return {
            "section_a": {
                "id": self.section_a.section_id,
                "course": self.section_a.course_code,
                "section": self.section_a.section_code,
            },
            "section_b": {
                "id": self.section_b.section_id,
                "course": self.section_b.course_code,
                "section": self.section_b.section_code,
            },
            "day": self.day,
            "overlap_start": fmt(self.start),
            "overlap_end": fmt(self.end),
            "message": (
                f"{self.section_a.course_code} and {self.section_b.course_code} overlap on "
                f"{self.day} {fmt(self.start)}–{fmt(self.end)}."
            ),
        }


@dataclass
class ConflictResult:
    conflicts: list[ConflictItem]
    time_unavailable: list[SectionInfo]

    @property
    def is_conflict_free(self) -> bool:
        # NFR-REL-01: missing meeting times are never proof of a conflict-free schedule.
        return not self.conflicts and not self.time_unavailable


def conflicts_between(a: SectionInfo, b: SectionInfo) -> list[ConflictItem]:
    found = []
    for sa in a.slots:
        for sb in b.slots:
            ov = sa.overlap(sb)
            if ov:
                found.append(ConflictItem(a, b, sa.day, ov[0], ov[1]))
    return found


def detect_conflicts(sections: list[SectionInfo]) -> ConflictResult:
    conflicts: list[ConflictItem] = []
    unavailable = [s for s in sections if not s.has_meeting_times()]
    timed = [s for s in sections if s.has_meeting_times()]
    # Sort by first meeting so pairs come out in a stable, readable order.
    timed.sort(key=lambda s: min((DAY_ORDER.get(x.day, 9), x.start) for x in s.slots))
    for a, b in combinations(timed, 2):
        conflicts.extend(conflicts_between(a, b))
    conflicts.sort(key=lambda c: (DAY_ORDER.get(c.day, 9), c.start))
    return ConflictResult(conflicts, unavailable)


def fits(candidate: SectionInfo, others: list[SectionInfo]) -> bool:
    if not candidate.has_meeting_times():
        return False  # cannot prove it fits
    return all(not conflicts_between(candidate, o) for o in others)


def find_alternatives(target: SectionInfo, plan: list[SectionInfo], candidates: list[SectionInfo]) -> list[SectionInfo]:
    """Other sections of the same course that do not clash with the rest of the plan."""
    rest = [s for s in plan if s.section_id != target.section_id and s.course_code != target.course_code]
    alts = [
        c
        for c in candidates
        if c.section_id != target.section_id
        and c.course_code == target.course_code
        and (c.seats is None or c.seats > 0)
        and fits(c, rest)
    ]
    return sorted(alts, key=lambda s: (-(s.seats or 0), s.section_code))
