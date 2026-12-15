"""Unit tests – timetable generator (beyond the SRS)."""

import pytest

from app.services.conflict_engine import SectionInfo, Slot, conflicts_between, to_minutes
from app.services.timetable_generator import Preferences, generate

pytestmark = pytest.mark.unit


def sec(sid, code, section, *slots, seats=10):
    return SectionInfo(sid, code, section, [Slot.of(*s) for s in slots], seats=seats)


def ids(result):
    return [[s.section_id for s in o.sections] for o in result.options]


def test_picks_the_only_combination_without_overlaps():
    courses = {
        "MATH": [sec(1, "MATH", "01", ("TUE", "10:00", "11:00"))],
        "PSY": [sec(2, "PSY", "01", ("TUE", "10:30", "11:45")), sec(3, "PSY", "02", ("MON", "12:00", "12:50"))],
    }
    result = generate(courses)
    assert ids(result) == [[1, 3]]
    assert result.problems == [] and not result.truncated


def test_no_result_ever_has_an_overlap():
    def slot(c, s):
        return (("MON", "TUE", "WED")[s % 3], f"{8 + c + s:02d}:00", f"{9 + c + s:02d}:30")

    courses = {f"C{c}": [sec(c * 10 + s, f"C{c}", f"0{s}", slot(c, s)) for s in range(3)] for c in range(5)}
    result = generate(courses, max_results=10)
    assert result.options
    for option in result.options:
        assert len({s.course_code for s in option.sections}) == 5
        pairs = [(a, b) for i, a in enumerate(option.sections) for b in option.sections[i + 1 :]]
        assert not any(conflicts_between(a, b) for a, b in pairs)


def test_fewer_days_on_campus_ranks_first():
    courses = {
        "A": [sec(1, "A", "01", ("MON", "09:00", "10:00"))],
        "B": [sec(2, "B", "01", ("TUE", "09:00", "10:00")), sec(3, "B", "02", ("MON", "10:00", "11:00"))],
    }
    result = generate(courses)
    assert ids(result) == [[1, 3], [1, 2]]
    assert result.options[0].days_on_campus == 1 and result.options[0].gap_minutes == 0


def test_smaller_gaps_rank_first_on_equal_days():
    courses = {
        "A": [sec(1, "A", "01", ("MON", "09:00", "10:00"))],
        "B": [sec(2, "B", "01", ("MON", "15:00", "16:00")), sec(3, "B", "02", ("MON", "10:00", "11:00"))],
    }
    assert ids(generate(courses)) == [[1, 3], [1, 2]]


def test_preferences_rank_but_never_remove():
    courses = {
        "A": [sec(1, "A", "01", ("MON", "08:00", "09:00")), sec(2, "A", "02", ("FRI", "11:00", "12:00"))],
    }
    prefs = Preferences(earliest_start=to_minutes("10:00"), free_days=frozenset({"FRI"}))
    result = generate(courses, prefs)
    assert ids(result) == [[1], [2]] or ids(result) == [[2], [1]]
    by_id = {o.sections[0].section_id: o.violations for o in result.options}
    assert by_id[1] == ["A: class at 08:00 on Mon (before 10:00)"]
    assert by_id[2] == ["A: class on Fri, which you wanted free"]

    late = Preferences(latest_end=to_minutes("11:30"))
    assert generate(courses, late).options[0].sections[0].section_id == 1


def test_full_sections_are_skipped_unless_asked():
    full = sec(1, "A", "01", ("MON", "09:00", "10:00"), seats=0)
    courses = {"A": [full, sec(2, "A", "02", ("TUE", "09:00", "10:00"))]}
    assert ids(generate(courses)) == [[2]]
    assert sorted(ids(generate(courses, Preferences(include_full=True)))) == [[1], [2]]
    only_full = {"A": [sec(1, "A", "01", ("MON", "09:00", "10:00"), seats=0)]}
    assert generate(only_full).problems == ["Every section of A is full."]


def test_explains_when_nothing_fits():
    courses = {
        "A": [sec(1, "A", "01", ("MON", "09:00", "10:00"))],
        "B": [sec(2, "B", "01", ("MON", "09:30", "10:30"))],
    }
    result = generate(courses)
    assert result.options == [] and result.problems == ["A and B overlap in every section."]
    assert generate({"A": []}).problems == ["A has no sections this term."]


def test_sections_without_times_never_clash():
    courses = {"A": [sec(1, "A", "01")], "B": [sec(2, "B", "01", ("MON", "09:00", "10:00"))]}
    assert ids(generate(courses)) == [[1, 2]]


def test_search_stops_at_the_node_limit():
    courses = {f"C{c}": [sec(c * 100 + s, f"C{c}", f"{s:02d}") for s in range(8)] for c in range(8)}
    result = generate(courses, max_nodes=1000)
    assert result.truncated and result.explored == 1001
    assert len(result.options) == 5
