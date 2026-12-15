"""Calendar export (beyond the SRS): a plan as an iCalendar (.ics) file, RFC 5545.

Each class meeting becomes one weekly repeating event, so Google Calendar, Apple Calendar and Outlook show the
whole semester. Times are local Turkish time (Europe/Istanbul, UTC+3 all year). Sections without published times
cannot be placed and are listed in the calendar description instead.
"""

from datetime import date, datetime, timedelta, timezone

from app import models

TZID = "Europe/Istanbul"
DAY_INDEX = {"MON": 0, "TUE": 1, "WED": 2, "THU": 3, "FRI": 4, "SAT": 5, "SUN": 6}
# Turkey has used UTC+3 all year since 2016, so one fixed rule describes the zone.
VTIMEZONE = [
    "BEGIN:VTIMEZONE",
    f"TZID:{TZID}",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0300",
    "TZOFFSETTO:+0300",
    "TZNAME:+03",
    "END:STANDARD",
    "END:VTIMEZONE",
]


def escape(text: str) -> str:
    """RFC 5545 TEXT escaping: backslash, semicolon, comma and newlines."""
    return (
        text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n")
    )


def fold(line: str) -> str:
    """Split a content line into pieces of at most 75 octets (UTF-8), continuation lines start with a space."""
    data = line.encode("utf-8")
    if len(data) <= 75:
        return line
    parts, current, limit = [], b"", 75
    for ch in line:
        encoded = ch.encode("utf-8")
        if len(current) + len(encoded) > limit:
            parts.append(current.decode("utf-8"))
            current, limit = b"", 74  # continuation lines lose one octet to the leading space
        current += encoded
    parts.append(current.decode("utf-8"))
    return "\r\n ".join(parts)


def first_occurrence(start: date, day: str) -> date:
    """The first date on or after `start` that falls on `day` ("MON"…"SUN")."""
    return start + timedelta(days=(DAY_INDEX[day] - start.weekday()) % 7)


def _local(d: date, hhmm: str) -> str:
    return f"{d:%Y%m%d}T{hhmm.replace(':', '')}00"


def build_ics(
    plan: models.DraftPlan, start: date, weeks: int, conflicting_ids: set[int], now: datetime | None = None
) -> str:
    """The plan as .ics text (CRLF line endings). `weeks` = how many times each weekly class repeats."""
    stamp = (now or datetime.now(timezone.utc)).strftime("%Y%m%dT%H%M%SZ")
    header = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//UCPERT//University Course Planner//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{escape(f'UCPERT – {plan.semester}')}",
        f"X-WR-TIMEZONE:{TZID}",
    ]
    events, unplaced = [], []
    for entry in sorted(plan.entries, key=lambda e: (e.section.course.code, e.section.section_code)):
        section, course = entry.section, entry.section.course
        if not section.meetings:
            unplaced.append(f"{course.code}-{section.section_code}")
            continue
        for m in sorted(section.meetings, key=lambda m: (DAY_INDEX[m.day_of_week], m.start_time)):
            first = first_occurrence(start, m.day_of_week)
            details = [f"Section {section.section_code}"]
            if section.instructor:
                details.append(f"Instructor: {section.instructor}")
            details.append(f"UCPERT plan: {plan.semester}")
            if section.id in conflicting_ids:
                details.append("Warning: overlaps another course in this plan.")
            uid = f"ucpert-plan{plan.id}-section{section.id}-{m.day_of_week.lower()}-{m.start_time.replace(':', '')}"
            events += [
                "BEGIN:VEVENT",
                f"UID:{uid}@ucpert",
                f"DTSTAMP:{stamp}",
                f"DTSTART;TZID={TZID}:{_local(first, m.start_time)}",
                f"DTEND;TZID={TZID}:{_local(first, m.end_time)}",
                f"RRULE:FREQ=WEEKLY;COUNT={weeks}",
                f"SUMMARY:{escape(f'{course.code} {course.title}')}",
                f"DESCRIPTION:{escape(chr(10).join(details))}",
            ]
            if m.location:
                events.append(f"LOCATION:{escape(m.location)}")
            events.append("END:VEVENT")
    if unplaced:
        header.append(f"X-WR-CALDESC:{escape('Not in the calendar (times not published yet): ' + ', '.join(unplaced))}")
    lines = header + VTIMEZONE + events + ["END:VCALENDAR"]
    return "\r\n".join(fold(line) for line in lines) + "\r\n"
