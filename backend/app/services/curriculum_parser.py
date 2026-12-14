"""Curriculum Service: JSON/PDF parser and validator (SRS FR-05, FR-06; SDD SD-1, AD-1).

Both formats are turned into the same plain-dict structure, then validated by one function,
so the rest of the system never sees partially valid data (NFR-REL-03).

JSON template (see docs/curriculum_template.json):
{
  "program": "Computer Engineering",
  "completed_courses": [{"code": "CS101", "grade": "BB"}],
  "courses": [
    {"code": "CS201", "title": "Data Structures", "credits": 4,
     "is_elective": false, "category": "core",
     "prerequisites": ["CS101"] | [{"code": "CS101", "min_grade": "CC"}],
     "sections": [{"section": "01", "instructor": "...", "seats": 30,
                   "meetings": [{"day": "MON", "start": "09:00", "end": "09:50"}]}]}
  ]
}

PDF layout: one course-section per line, pipe separated:
  CODE | Title | credits | core/elective[:category] | prereq: A, B | section | MON 09:00-09:50; WED 09:00-09:50 | seats
A line "PROGRAM: <name>" sets the programme name.
"""

import io
import json
import re

from app.services.errors import UnsupportedFormat, ValidationFailed

DAYS = ("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")
GRADES = ("AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
CODE_RE = re.compile(r"^[A-Z]{2,5}\s?\d{3,4}[A-Z]?$")


def detect_format(filename: str, content_type: str | None, data: bytes) -> str:
    name = (filename or "").lower()
    if name.endswith(".json") or (content_type or "").endswith("/json"):
        return "JSON"
    if name.endswith(".pdf") or content_type == "application/pdf" or data[:5] == b"%PDF-":
        return "PDF"
    raise UnsupportedFormat(
        "Unsupported file type. Please upload a .json or .pdf curriculum file.",
        [{"field": "file", "message": f"'{filename}' is not JSON or PDF."}],
    )


def parse_json_bytes(data: bytes) -> dict:
    try:
        doc = json.loads(data.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValidationFailed("The JSON file could not be read.", [{"field": "file", "message": str(exc)}]) from exc
    if not isinstance(doc, dict):
        raise ValidationFailed(
            "The JSON file must contain an object at the top level.",
            [{"field": "$", "message": "Expected an object with a 'courses' list."}],
        )
    return doc


def _parse_meetings(text: str) -> list[dict]:
    meetings = []
    for chunk in filter(None, (c.strip() for c in text.split(";"))):
        m = re.match(r"^([A-Za-z]{3})\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$", chunk)
        if not m:
            meetings.append({"day": chunk, "start": "", "end": ""})  # validator reports it
            continue
        day, start, end = m.groups()
        meetings.append({"day": day.upper(), "start": start.zfill(5), "end": end.zfill(5)})
    return meetings


def parse_pdf_bytes(data: bytes) -> dict:
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        text = "\n".join((page.extract_text() or "") for page in reader.pages)
    except Exception as exc:  # pypdf raises many different error types for corrupt files
        raise ValidationFailed("The PDF file could not be read.", [{"field": "file", "message": str(exc)}]) from exc

    program = None
    courses: dict[str, dict] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if line.upper().startswith("PROGRAM:"):
            program = line.split(":", 1)[1].strip()
            continue
        if line.count("|") < 6:
            continue
        cols = [c.strip() for c in line.split("|")]
        code, title, credits, kind, prereq, section, meetings = cols[:7]
        seats = cols[7] if len(cols) > 7 else None
        if code.upper() == "CODE":
            continue  # header row
        kind_name, _, category = kind.partition(":")
        course = courses.setdefault(
            code,
            {
                "code": code,
                "title": title,
                "credits": int(credits) if credits.isdigit() else credits,
                "is_elective": kind_name.strip().lower() == "elective",
                "category": category.strip() or None,
                "prerequisites": [
                    p.strip()
                    for p in prereq.split(":", 1)[-1].split(",")
                    if p.strip() and p.strip() != "-" and ":" not in p
                ],
                "sections": [],
            },
        )
        course["sections"].append(
            {
                "section": section,
                "seats": int(seats) if seats and seats.isdigit() else None,
                "meetings": _parse_meetings(meetings) if meetings and meetings != "-" else [],
            }
        )
    if not courses:
        raise ValidationFailed(
            "No course rows were found in the PDF.",
            [{"field": "file", "message": "Use the UCPERT PDF layout: one pipe-separated row per section."}],
        )
    return {"program": program, "courses": list(courses.values())}


def to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def _as_list(value, path, errors, what):
    """Optional list field: None -> [], list -> list, anything else -> validation error (BUG-03/04)."""
    if value is None:
        return []
    if isinstance(value, list):
        return value
    errors.append({"field": path, "message": f"{what} must be a list."})
    return []


def _is_whole_number(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)  # BUG-05: True is an int in Python


def validate_curriculum(doc: dict) -> dict:
    """Validate and normalise a parsed curriculum. Raises ValidationFailed listing every problem."""
    errors: list[dict] = []

    def err(path, message):
        errors.append({"field": path, "message": message})

    courses = doc.get("courses")
    if not isinstance(courses, list) or not courses:
        err("courses", "At least one course is required.")
        raise ValidationFailed("The curriculum is missing required data.", errors)

    seen_codes = set()
    normalised = []
    for i, c in enumerate(courses):
        p = f"courses[{i}]"
        if not isinstance(c, dict):
            err(p, "Each course must be an object.")
            continue
        code = str(c.get("code", "")).strip().upper()
        if not code:
            err(f"{p}.code", "Course code is required.")
        elif not CODE_RE.match(code):
            err(f"{p}.code", f"'{code}' is not a valid course code (e.g. CS201).")
        elif code.replace(" ", "") in seen_codes:
            err(f"{p}.code", f"Duplicate course code '{code}'.")
        code = code.replace(" ", "")
        seen_codes.add(code)

        title = str(c.get("title", "")).strip()
        if not title:
            err(f"{p}.title", "Course title is required.")

        credits = c.get("credits")
        if credits is not None and (not _is_whole_number(credits) or credits < 0 or credits > 30):
            err(f"{p}.credits", "Credits must be a whole number between 0 and 30.")

        prereqs = []
        for j, pr in enumerate(_as_list(c.get("prerequisites"), f"{p}.prerequisites", errors, "Prerequisites")):
            if isinstance(pr, str):
                pr = {"code": pr}
            if not isinstance(pr, dict) or not pr.get("code"):
                err(f"{p}.prerequisites[{j}]", "Prerequisite must have a course code.")
                continue
            min_grade = str(pr.get("min_grade", "DD")).upper()
            if min_grade not in GRADES:
                err(f"{p}.prerequisites[{j}].min_grade", f"Unknown grade '{min_grade}'.")
            prereqs.append({"code": str(pr["code"]).strip().upper().replace(" ", ""), "min_grade": min_grade})

        sections = []
        for k, s in enumerate(_as_list(c.get("sections"), f"{p}.sections", errors, "Sections")):
            sp = f"{p}.sections[{k}]"
            if not isinstance(s, dict) or not str(s.get("section", "")).strip():
                err(f"{sp}.section", "Section code is required.")
                continue
            seats = s.get("seats")
            if seats is not None and (not _is_whole_number(seats) or seats < 0):
                err(f"{sp}.seats", "Seats must be zero or a positive whole number.")
            meetings = []
            for m_i, m in enumerate(_as_list(s.get("meetings"), f"{sp}.meetings", errors, "Meetings")):
                mp = f"{sp}.meetings[{m_i}]"
                if not isinstance(m, dict):
                    err(mp, "Each meeting must be an object with day, start and end.")
                    continue
                day = str(m.get("day", "")).upper()[:3]
                start, end = str(m.get("start", "")), str(m.get("end", ""))
                ok = True
                if day not in DAYS:
                    err(f"{mp}.day", f"Day must be one of {', '.join(DAYS)}.")
                    ok = False
                for name, val in (("start", start), ("end", end)):
                    if not TIME_RE.match(val):
                        err(f"{mp}.{name}", f"'{val}' is not a valid HH:MM time.")
                        ok = False
                if ok and to_minutes(start) >= to_minutes(end):
                    err(mp, f"Start time {start} must be before end time {end}.")
                    ok = False
                if ok:
                    meetings.append({"day": day, "start": start, "end": end, "location": m.get("location")})
            sections.append(
                {
                    "section": str(s["section"]).strip(),
                    "instructor": s.get("instructor"),
                    "seats": seats,
                    "meetings": meetings,
                }
            )

        normalised.append(
            {
                "code": code,
                "title": title,
                "credits": credits,
                "is_elective": bool(c.get("is_elective", False)),
                "category": c.get("category"),
                "prerequisites": prereqs,
                "sections": sections,
            }
        )

    completed = []
    for i, cc in enumerate(_as_list(doc.get("completed_courses"), "completed_courses", errors, "Completed courses")):
        grade = str(cc.get("grade", "")).upper() if isinstance(cc, dict) else ""
        if not isinstance(cc, dict) or not cc.get("code") or grade not in GRADES:
            err(f"completed_courses[{i}]", "Completed course needs a code and a valid letter grade (AA–FF).")
            continue
        completed.append({"code": str(cc["code"]).strip().upper().replace(" ", ""), "grade": grade})

    if errors:
        raise ValidationFailed("The curriculum is missing required data.", errors)
    return {"program": doc.get("program"), "courses": normalised, "completed_courses": completed}


def parse_and_validate(filename: str, content_type: str | None, data: bytes) -> tuple[str, dict]:
    if not data:
        raise ValidationFailed("The uploaded file is empty.", [{"field": "file", "message": "Empty file."}])
    fmt = detect_format(filename, content_type, data)
    doc = parse_json_bytes(data) if fmt == "JSON" else parse_pdf_bytes(data)
    return fmt, validate_curriculum(doc)
