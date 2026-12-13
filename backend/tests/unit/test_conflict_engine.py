"""Unit tests – ConflictEngine (FR-13, FR-14, FR-15, NFR-REL-01, NFR-MAI-03)."""

import time

import pytest

from app.services.conflict_engine import (
    SectionInfo,
    Slot,
    detect_conflicts,
    find_alternatives,
    fits,
)

pytestmark = pytest.mark.unit


def sec(sid, code, section="01", *slots, seats=10):
    return SectionInfo(sid, code, section, [Slot.of(*s) for s in slots], seats=seats)


@pytest.mark.parametrize(
    "a, b, expected",
    [
        (("TUE", "10:00", "11:00"), ("TUE", "10:30", "11:45"), True),  # partial overlap (design example)
        (("TUE", "10:00", "11:00"), ("TUE", "11:00", "12:00"), False),  # back-to-back is allowed
        (("TUE", "10:00", "11:00"), ("THU", "10:00", "11:00"), False),  # same time, different day
        (("MON", "09:00", "12:00"), ("MON", "10:00", "10:30"), True),  # one inside the other
        (("MON", "09:00", "10:00"), ("MON", "09:00", "10:00"), True),  # identical slot
        (("MON", "08:00", "08:59"), ("MON", "09:00", "10:00"), False),  # one-minute gap
    ],
)
def test_slot_overlap_boundaries(a, b, expected):
    # Arrange
    s1, s2 = Slot.of(*a), Slot.of(*b)
    # Act / Assert – overlap must be symmetric
    assert s1.overlaps_with(s2) is expected
    assert s2.overlaps_with(s1) is expected


def test_detects_conflict_and_reports_overlap_interval():
    # Arrange – MATH221 and PSY101-01 from the UCPERT design idea
    math = sec(1, "MATH221", "01", ("TUE", "10:00", "11:00"), ("THU", "10:00", "11:00"))
    psy = sec(2, "PSY101", "01", ("TUE", "10:30", "11:45"), ("THU", "10:30", "11:45"))
    cs = sec(3, "CS201", "01", ("MON", "09:00", "09:50"))

    # Act
    result = detect_conflicts([math, psy, cs])

    # Assert – one conflict per overlapping meeting day, with the exact interval
    assert [c.day for c in result.conflicts] == ["TUE", "THU"]
    first = result.conflicts[0].to_dict()
    assert {first["section_a"]["course"], first["section_b"]["course"]} == {"MATH221", "PSY101"}
    assert (first["overlap_start"], first["overlap_end"]) == ("10:30", "11:00")
    assert "overlap on TUE 10:30–11:00" in first["message"]
    assert not result.is_conflict_free


def test_no_conflicts_for_disjoint_schedule():
    plan = [
        sec(1, "CS201", "01", ("MON", "09:00", "09:50")),
        sec(2, "ENG210", "01", ("MON", "13:00", "14:15")),
        sec(3, "ECON101", "01", ("TUE", "14:00", "15:15")),
    ]
    result = detect_conflicts(plan)
    assert result.conflicts == []
    assert result.is_conflict_free


def test_missing_meeting_times_is_not_reported_as_conflict_free():
    # NFR-REL-01: no times != no conflict
    plan = [sec(1, "CS201", "01", ("MON", "09:00", "09:50")), sec(2, "HIST120", "01")]
    result = detect_conflicts(plan)
    assert result.conflicts == []
    assert [s.course_code for s in result.time_unavailable] == ["HIST120"]
    assert result.is_conflict_free is False


def test_three_way_conflict_reports_every_pair():
    a = sec(1, "A100", "01", ("WED", "10:00", "12:00"))
    b = sec(2, "B100", "01", ("WED", "11:00", "13:00"))
    c = sec(3, "C100", "01", ("WED", "11:30", "12:30"))
    pairs = {
        frozenset((x.section_a.course_code, x.section_b.course_code)) for x in detect_conflicts([a, b, c]).conflicts
    }
    assert pairs == {frozenset(("A100", "B100")), frozenset(("A100", "C100")), frozenset(("B100", "C100"))}


def test_find_alternatives_returns_only_fitting_sections_with_seats():
    # Arrange
    math = sec(1, "MATH221", "01", ("TUE", "10:00", "11:00"))
    psy01 = sec(2, "PSY101", "01", ("TUE", "10:30", "11:45"))
    psy02 = sec(3, "PSY101", "02", ("MON", "12:00", "12:50"), seats=14)  # fits
    psy03 = sec(4, "PSY101", "03", ("TUE", "10:00", "10:50"), seats=5)  # clashes with MATH221
    psy04 = sec(5, "PSY101", "04", ("FRI", "08:00", "08:50"), seats=0)  # full
    psy05 = sec(6, "PSY101", "05")  # no times

    # Act
    alts = find_alternatives(psy01, [math, psy01], [psy01, psy02, psy03, psy04, psy05])

    # Assert
    assert [a.section_code for a in alts] == ["02"]


def test_find_alternatives_empty_when_nothing_fits():
    math = sec(1, "MATH221", "01", ("TUE", "10:00", "11:00"))
    psy01 = sec(2, "PSY101", "01", ("TUE", "10:30", "11:45"))
    assert find_alternatives(psy01, [math, psy01], [psy01]) == []


def test_fits_is_false_for_section_without_times():
    assert fits(sec(9, "HIST120", "01"), []) is False


def test_detection_is_fast_for_a_full_week():
    # NFR-PER-01 at unit level: 12 sections x 3 meetings checked well under 200 ms
    days = ["MON", "TUE", "WED", "THU", "FRI"]
    plan = [
        sec(
            i, f"C{i:03d}", "01", *[(days[(i + k) % 5], f"{8 + i % 9:02d}:00", f"{9 + i % 9:02d}:15") for k in range(3)]
        )
        for i in range(12)
    ]
    start = time.perf_counter()
    for _ in range(100):
        detect_conflicts(plan)
    per_call_ms = (time.perf_counter() - start) * 1000 / 100
    assert per_call_ms < 200
