"""Timetable generator (beyond the SRS): find section combinations without overlaps.

Given the courses a student wants, try one section per course (depth-first, courses with the fewest sections first)
and keep every combination where no two classes overlap. Preferences are *soft*: a combination that breaks one is
still returned, ranked below the ones that do not. Ranking: fewer preference breaks, then fewer days on campus, then
less idle time between classes, then an earlier last class. The search stops after `max_nodes` steps so a long
course list cannot hang the server; `truncated` then says the best results may be missing.
"""

import heapq
from dataclasses import dataclass, field
from itertools import combinations

from app.services.conflict_engine import DAY_ORDER, SectionInfo, conflicts_between, fmt

DAY_NAME = {"MON": "Mon", "TUE": "Tue", "WED": "Wed", "THU": "Thu", "FRI": "Fri", "SAT": "Sat", "SUN": "Sun"}


@dataclass(frozen=True)
class Preferences:
    earliest_start: int | None = None  # minutes since midnight
    latest_end: int | None = None
    free_days: frozenset[str] = frozenset()
    include_full: bool = False  # sections with 0 seats left


@dataclass
class Option:
    sections: list[SectionInfo]
    violations: list[str]
    days_on_campus: int
    gap_minutes: int
    last_end: int

    @property
    def rank(self) -> tuple:
        return (len(self.violations), self.days_on_campus, self.gap_minutes, self.last_end)


@dataclass
class Result:
    options: list[Option]
    problems: list[str] = field(default_factory=list)
    explored: int = 0
    truncated: bool = False


def section_violations(s: SectionInfo, prefs: Preferences) -> list[str]:
    found = []
    for slot in s.slots:
        day = DAY_NAME.get(slot.day, slot.day)
        if prefs.earliest_start is not None and slot.start < prefs.earliest_start:
            found.append(f"{s.course_code}: class at {fmt(slot.start)} on {day} (before {fmt(prefs.earliest_start)})")
        if prefs.latest_end is not None and slot.end > prefs.latest_end:
            found.append(f"{s.course_code}: class until {fmt(slot.end)} on {day} (after {fmt(prefs.latest_end)})")
        if slot.day in prefs.free_days:
            found.append(f"{s.course_code}: class on {day}, which you wanted free")
    return list(dict.fromkeys(found))  # keep order, drop repeats (e.g. two meetings on the same free day)


def describe(sections: list[SectionInfo], prefs: Preferences) -> Option:
    by_day: dict[str, list[tuple[int, int]]] = {}
    for s in sections:
        for slot in s.slots:
            by_day.setdefault(slot.day, []).append((slot.start, slot.end))
    gaps = 0
    last_end = 0
    for times in by_day.values():
        times.sort()
        for (_, end), (start, _) in zip(times, times[1:], strict=False):
            gaps += max(0, start - end)
        last_end = max(last_end, max(e for _, e in times))
    ordered = sorted(sections, key=lambda s: s.course_code)
    violations = [v for s in ordered for v in section_violations(s, prefs)]
    return Option(ordered, violations, len(by_day), gaps, last_end)


def always_clashing(courses: dict[str, list[SectionInfo]]) -> list[str]:
    """Pairs of courses where every section of one overlaps every section of the other."""
    found = []
    for (a, sa), (b, sb) in combinations(sorted(courses.items()), 2):
        timed_a = [s for s in sa if s.slots]
        timed_b = [s for s in sb if s.slots]
        all_timed = timed_a and timed_b and len(timed_a) == len(sa) and len(timed_b) == len(sb)
        if all_timed and all(conflicts_between(x, y) for x in timed_a for y in timed_b):
            found.append(f"{a} and {b} overlap in every section.")
    return found


def generate(
    courses: dict[str, list[SectionInfo]],
    prefs: Preferences = Preferences(),  # noqa: B008 – frozen dataclass, safe as a default
    max_results: int = 5,
    max_nodes: int = 50_000,
) -> Result:
    problems = []
    candidates: dict[str, list[SectionInfo]] = {}
    for code, sections in courses.items():
        usable = [s for s in sections if prefs.include_full or s.seats is None or s.seats > 0]
        if not sections:
            problems.append(f"{code} has no sections this term.")
        elif not usable:
            problems.append(f"Every section of {code} is full.")
        candidates[code] = usable
    if problems:
        return Result([], problems)

    # Fewest choices first: dead ends are found early. Within a course, sections that break no preference first.
    order = sorted(candidates, key=lambda c: (len(candidates[c]), c))
    for code in order:
        candidates[code].sort(key=lambda s: (len(section_violations(s, prefs)), s.section_code))

    best: list[tuple] = []  # max-heap by rank (negated), at most max_results
    seen: set[tuple[int, ...]] = set()
    explored = 0
    truncated = False

    def visit(i: int, chosen: list[SectionInfo]):
        nonlocal explored, truncated
        if truncated:
            return
        explored += 1
        if explored > max_nodes:
            truncated = True
            return
        if i == len(order):
            key = tuple(sorted(s.section_id for s in chosen))
            if key in seen:
                return
            seen.add(key)
            option = describe(chosen, prefs)
            entry = (tuple(-x for x in option.rank), key, option)
            if len(best) < max_results:
                heapq.heappush(best, entry)
            elif entry[0] > best[0][0]:  # better (smaller rank) than the worst kept
                heapq.heapreplace(best, entry)
            return
        for s in candidates[order[i]]:
            if all(not conflicts_between(s, other) for other in chosen):
                chosen.append(s)
                visit(i + 1, chosen)
                chosen.pop()

    visit(0, [])
    options = [entry[2] for entry in sorted(best, key=lambda e: (tuple(-x for x in e[0]), e[1]))]
    if not options:
        problems = always_clashing(candidates) or ["No timetable without overlaps exists for these courses."]
    return Result(options, problems, explored, truncated)


def sort_days(days: list[str]) -> list[str]:
    return sorted(days, key=lambda d: DAY_ORDER.get(d, 9))
