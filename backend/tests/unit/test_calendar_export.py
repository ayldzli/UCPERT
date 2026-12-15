"""Unit tests – calendar export (.ics, beyond the SRS). ORM objects are SimpleNamespace stand-ins."""

from datetime import date, datetime, timezone
from types import SimpleNamespace

import pytest
from icalendar import Calendar

from app.services.calendar_export import build_ics, escape, first_occurrence, fold

pytestmark = pytest.mark.unit

NOW = datetime(2026, 12, 15, 9, 0, tzinfo=timezone.utc)


def section(sid, code, title, sec, meetings, instructor=None):
    course = SimpleNamespace(code=code, title=title)
    slots = [SimpleNamespace(day_of_week=d, start_time=s, end_time=e, location=loc) for d, s, e, loc in meetings]
    return SimpleNamespace(id=sid, section_code=sec, instructor=instructor, course=course, meetings=slots)


def plan(*sections, semester="Fall 2026"):
    return SimpleNamespace(id=1, semester=semester, entries=[SimpleNamespace(section=s) for s in sections])


MATH = section(5, "MATH221", "Calculus II", "01", [("TUE", "10:00", "11:00", "B-204"), ("THU", "10:00", "11:00", None)])
PSY = section(6, "PSY101", "Introduction to Psychology", "01", [("TUE", "10:30", "11:45", None)], "Dr. Kaya")
HIST = section(9, "HIST120", "World History", "01", [])


def parse(text):
    return Calendar.from_ical(text)


def test_each_meeting_is_a_weekly_event_starting_on_the_first_matching_day():
    # Arrange – classes start on Monday 21 Sep 2026
    text = build_ics(plan(MATH), date(2026, 9, 21), 14, set(), NOW)
    # Act
    events = parse(text).walk("VEVENT")
    # Assert – Tuesday 22 Sep and Thursday 24 Sep, 14 times each, local Istanbul time
    assert [str(e["SUMMARY"]) for e in events] == ["MATH221 Calculus II"] * 2
    assert [e.decoded("DTSTART").replace(tzinfo=None) for e in events] == [
        datetime(2026, 9, 22, 10, 0),
        datetime(2026, 9, 24, 10, 0),
    ]
    assert all(e["DTSTART"].params["TZID"] == "Europe/Istanbul" for e in events)
    assert all(e["RRULE"]["COUNT"] == [14] and e["RRULE"]["FREQ"] == ["WEEKLY"] for e in events)
    assert str(events[0]["LOCATION"]) == "B-204" and "LOCATION" not in events[1]


def test_conflicting_sections_get_a_warning_and_instructor_is_listed():
    text = build_ics(plan(MATH, PSY), date(2026, 9, 21), 14, {5, 6}, NOW)
    psy = [e for e in parse(text).walk("VEVENT") if str(e["SUMMARY"]).startswith("PSY101")][0]
    description = str(psy["DESCRIPTION"])
    assert "Instructor: Dr. Kaya" in description and "overlaps another course" in description


def test_sections_without_times_are_named_in_the_calendar_description():
    cal = parse(build_ics(plan(MATH, HIST), date(2026, 9, 21), 14, set(), NOW))
    assert "HIST120-01" in str(cal["X-WR-CALDESC"])
    assert not any("HIST120" in str(e["SUMMARY"]) for e in cal.walk("VEVENT"))


def test_calendar_has_timezone_name_and_crlf_lines_of_at_most_75_octets():
    long_title = section(
        7,
        "ART105",
        "Visual Thinking, Colour; Light and Space – a very long course title",
        "02",
        [("MON", "15:00", "16:15", "Sanat Fakültesi, Atölye 3")],
    )
    text = build_ics(plan(long_title, semester="Güz 2026"), date(2026, 9, 21), 14, set(), NOW)
    assert text.endswith("\r\n") and "\n" not in text.replace("\r\n", "")
    assert all(len(line.encode("utf-8")) <= 75 for line in text.split("\r\n"))
    cal = parse(text)
    assert str(cal["X-WR-CALNAME"]) == "UCPERT – Güz 2026"
    assert cal.walk("VTIMEZONE")[0]["TZID"] == "Europe/Istanbul"
    assert (
        str(cal.walk("VEVENT")[0]["SUMMARY"])
        == "ART105 Visual Thinking, Colour; Light and Space – a very long course title"
    )


def test_empty_plan_is_a_valid_calendar_without_events():
    cal = parse(build_ics(plan(), date(2026, 9, 21), 14, set(), NOW))
    assert cal.walk("VEVENT") == []


def test_uids_are_stable_and_unique():
    first = build_ics(plan(MATH, PSY), date(2026, 9, 21), 14, set(), NOW)
    again = build_ics(plan(MATH, PSY), date(2026, 9, 21), 14, set(), datetime(2026, 12, 16, tzinfo=timezone.utc))
    uids = [str(e["UID"]) for e in parse(first).walk("VEVENT")]
    assert len(uids) == len(set(uids)) == 3
    assert uids == [str(e["UID"]) for e in parse(again).walk("VEVENT")]  # re-importing updates, not duplicates


@pytest.mark.parametrize(
    "start, day, expected",
    [
        (date(2026, 9, 21), "MON", date(2026, 9, 21)),
        (date(2026, 9, 21), "SUN", date(2026, 9, 27)),
        (date(2026, 9, 24), "TUE", date(2026, 9, 29)),
    ],
)
def test_first_occurrence(start, day, expected):
    assert first_occurrence(start, day) == expected


def test_escape_and_fold():
    assert escape("a,b;c\\d\ne") == "a\\,b\\;c\\\\d\\ne"
    folded = fold("X:" + "ü" * 60)  # 2 octets per ü
    assert all(len(part.encode("utf-8")) <= 75 for part in folded.split("\r\n"))
    assert folded.replace("\r\n ", "") == "X:" + "ü" * 60
