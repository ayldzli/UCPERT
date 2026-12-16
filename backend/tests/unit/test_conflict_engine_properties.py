"""Property-based tests – ConflictEngine (D1 success criterion: conflict detection 100 % accurate).

Instead of hand-picked examples, Hypothesis generates many random class meetings and plans and checks
rules that must hold for *every* input. If a rule breaks, Hypothesis shrinks the input to the smallest
failing example and prints it.
"""

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.conflict_engine import DAY_ORDER, SectionInfo, Slot, detect_conflicts, find_alternatives, fits

pytestmark = pytest.mark.unit

DAYS = list(DAY_ORDER)


@st.composite
def slots(draw, day=None):
    """A meeting between 00:00 and 23:59, 10 minutes to 4 hours long."""
    d = day or draw(st.sampled_from(DAYS))
    start = draw(st.integers(min_value=0, max_value=24 * 60 - 11))
    length = draw(st.integers(min_value=10, max_value=min(240, 24 * 60 - 1 - start)))
    return Slot(d, start, start + length)


def section_meetings(max_size=3):
    """0-3 meetings that don't overlap each other – the only kind the upload validator accepts (BUG-11)."""
    return st.lists(slots(), min_size=0, max_size=max_size).filter(
        lambda ms: not any(a.overlaps_with(b) for i, a in enumerate(ms) for b in ms[i + 1 :])
    )


@st.composite
def plans(draw, max_sections=6):
    """A plan of sections from different courses, each with 0-3 meetings (0 = times not published)."""
    n = draw(st.integers(min_value=0, max_value=max_sections))
    return [SectionInfo(i + 1, f"C{i:03d}", "01", draw(section_meetings()), seats=10) for i in range(n)]


def brute_force_overlap(a: Slot, b: Slot) -> bool:
    """Reference answer, minute by minute: do the two meetings share any minute?"""
    if a.day != b.day:
        return False
    return bool(set(range(a.start, a.end)) & set(range(b.start, b.end)))


@given(slots(), slots())
def test_overlap_is_symmetric(a, b):
    assert a.overlaps_with(b) == b.overlaps_with(a)


@given(slots(), slots())
def test_overlap_matches_minute_by_minute_reference(a, b):
    # The engine's interval maths must agree with the slow, obviously-correct answer
    assert a.overlaps_with(b) == brute_force_overlap(a, b)


@given(slots())
def test_a_meeting_always_overlaps_itself(a):
    assert a.overlaps_with(a)


@given(st.sampled_from(DAYS), st.integers(0, 1200), st.integers(10, 120), st.integers(10, 120))
def test_back_to_back_meetings_never_conflict(day, start, len_a, len_b):
    a = Slot(day, start, start + len_a)
    b = Slot(day, a.end, a.end + len_b)  # b starts the minute a ends
    assert not a.overlaps_with(b)


@given(slots(), slots())
def test_meetings_on_different_days_never_conflict(a, b):
    if a.day != b.day:
        assert not a.overlaps_with(b)


@given(plans())
@settings(max_examples=200)
def test_reported_conflicts_are_real_unique_and_complete(plan):
    result = detect_conflicts(plan)
    seen = set()
    for c in result.conflicts:
        # Real: the reported interval lies inside both meetings, on the same day
        assert c.start < c.end
        assert any(s.day == c.day and s.start <= c.start and c.end <= s.end for s in c.section_a.slots)
        assert any(s.day == c.day and s.start <= c.start and c.end <= s.end for s in c.section_b.slots)
        # Unique: each overlapping meeting pair is reported once
        key = (frozenset((c.section_a.section_id, c.section_b.section_id)), c.day, c.start, c.end)
        assert key not in seen
        seen.add(key)
    # Complete: every overlapping meeting pair (by the reference) is reported
    expected = 0
    for i, a in enumerate(plan):
        for b in plan[i + 1 :]:
            expected += sum(brute_force_overlap(x, y) for x in a.slots for y in b.slots)
    assert len(result.conflicts) == expected


@given(plans())
def test_missing_times_are_never_called_conflict_free(plan):
    result = detect_conflicts(plan)
    untimed = [s.section_id for s in plan if not s.slots]
    assert sorted(s.section_id for s in result.time_unavailable) == sorted(untimed)
    if untimed:
        assert not result.is_conflict_free  # NFR-REL-01


@given(plans(max_sections=4), st.lists(section_meetings(), min_size=1, max_size=5))
def test_every_suggested_alternative_really_fits(plan, candidate_meetings):
    # Arrange – the target course "T100" is in the plan with section 01; candidates are its other sections
    target = SectionInfo(1000, "T100", "01", [Slot("MON", 600, 660)], seats=10)
    candidates = [target] + [
        SectionInfo(2000 + i, "T100", f"{i + 2:02d}", meetings, seats=i % 3)
        for i, meetings in enumerate(candidate_meetings)
    ]
    # Act
    alts = find_alternatives(target, plan + [target], candidates)
    # Assert – every suggestion fits the rest of the plan, has seats and published times, and isn't the target
    for alt in alts:
        assert alt.section_id != target.section_id and alt.course_code == "T100"
        assert alt.seats is None or alt.seats > 0
        assert fits(alt, plan)
    # …and nothing that fits was left out
    left_out = [c for c in candidates[1:] if c not in alts]
    for c in left_out:
        assert (c.seats is not None and c.seats <= 0) or not fits(c, plan)
