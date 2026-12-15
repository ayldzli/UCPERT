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

Excel (.xlsx) layout – a feature beyond the SRS (see docs/curriculum_template.xlsx):
  first sheet, one row per course section, under a header row whose first cell is "Code":
  Code | Title | Credits | Type | Prerequisites | Section | Meetings | Seats | Instructor (optional)
  - Type: "core" or "elective", optionally ":<category>" (e.g. "elective:ai"); bare "core" = category "core"
  - Prerequisites: "CS101, MATH121" or "-"
  - Meetings: "MON 09:00-09:50; WED 09:00-09:50" or "-"  - optional row above the header: "Program" | <name>
  - optional second sheet "Completed": Code | Grade
  Validation errors name the spreadsheet row and column, e.g. "Row 7, Meetings".
"""

import io
import json
import re

from app.config import MAX_XLSX_ROWS
from app.services.errors import UnsupportedFormat, ValidationFailed

DAYS = ("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")
GRADES = ("AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
CODE_RE = re.compile(r"^[A-Z]{2,5}\s?\d{3,4}[A-Z]?$")


XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def detect_format(filename: str, content_type: str | None, data: bytes) -> str:
    name = (filename or "").lower()
    if name.endswith(".json") or (content_type or "").endswith("/json"):
        return "JSON"
    if name.endswith(".pdf") or content_type == "application/pdf" or data[:5] == b"%PDF-":
        return "PDF"
    # Not detected by the "PK" magic bytes: .docx and .zip files start with them too.
    if name.endswith(".xlsx") or content_type == XLSX_CONTENT_TYPE:
        return "XLSX"
    raise UnsupportedFormat(
        "Unsupported file type. Please upload a .json, .pdf or .xlsx curriculum file.",
        [{"field": "file", "message": f"'{filename}' is not JSON, PDF or Excel (.xlsx)."}],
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


def _category(kind: str, category: str) -> str | None:
    """Type column "core" / "elective" with optional ":category". A bare "core" means category "core"
    (as in the JSON template); a bare "elective" has no category."""
    category = category.strip()
    if category:
        return category
    return "core" if kind.strip().lower() == "core" else None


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
                "category": _category(kind_name, category),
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


XLSX_COLUMNS = ("code", "title", "credits", "type", "prerequisites", "section", "meetings", "seats", "instructor")


def _cell(value) -> str:
    """Excel cells can be text, numbers or empty: normalise to text (4.0 -> "4")."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _number_or_text(text: str):
    return int(text) if text.isdigit() else (text or None)


def _read_rows(ws) -> list[list[str]]:
    rows = []
    for r in ws.iter_rows(values_only=True):
        if len(rows) >= MAX_XLSX_ROWS:
            raise ValidationFailed(
                "The Excel file has too many rows.",
                [{"field": "file", "message": f"A sheet may have at most {MAX_XLSX_ROWS} rows."}],
            )
        rows.append([_cell(v) for v in r])
    return rows


def parse_xlsx_bytes(data: bytes) -> tuple[dict, dict]:
    """Return (curriculum dict, row map). The row map links courses[i] / sections[k] /
    completed_courses[j] to spreadsheet row numbers so errors can point at the right row."""
    try:
        from openpyxl import load_workbook

        # openpyxl uses defusedxml (a dependency) against XML entity attacks; rows are read one by one
        # and capped, so a small compressed file cannot expand into millions of rows in memory (BUG-26).
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        sheets = {ws.title.strip().lower(): ws for ws in wb.worksheets}
        rows = _read_rows(wb.worksheets[0])
        completed_rows = _read_rows(sheets["completed"]) if "completed" in sheets else []
    except ValidationFailed:
        raise
    except Exception as exc:  # openpyxl raises many different error types for corrupt files
        raise ValidationFailed(
            "The Excel file could not be read.", [{"field": "file", "message": str(exc) or type(exc).__name__}]
        ) from exc

    program, header_at = None, None
    for i, r in enumerate(rows):
        first = r[0].lower().rstrip(":") if r else ""
        if first == "program" and len(r) > 1:
            program = r[1] or None
        if first == "code":
            header_at = i
            break
    if header_at is None:
        raise ValidationFailed(
            "No header row was found in the Excel file.",
            [{"field": "file", "message": "Add a header row starting with 'Code' (see the template)."}],
        )

    courses: dict[str, dict] = {}
    rowmap: dict = {}
    for i in range(header_at + 1, len(rows)):
        cells = (rows[i] + [""] * len(XLSX_COLUMNS))[: len(XLSX_COLUMNS)]
        if not any(cells):
            continue  # empty row
        row_no = i + 1  # Excel rows are 1-based
        c = dict(zip(XLSX_COLUMNS, cells, strict=True))
        code = c["code"]
        if code not in courses:
            kind, _, category = c["type"].partition(":")
            courses[code] = {
                "code": code,
                "title": c["title"],
                "credits": _number_or_text(c["credits"]),
                "is_elective": kind.strip().lower() == "elective",
                "category": _category(kind, category),
                "prerequisites": [p.strip() for p in c["prerequisites"].split(",") if p.strip() and p.strip() != "-"],
                "sections": [],
            }
            rowmap[(len(courses) - 1, None)] = row_no
        course_index = list(courses).index(code)
        course = courses[code]
        rowmap[(course_index, len(course["sections"]))] = row_no
        course["sections"].append(
            {
                "section": c["section"],
                "instructor": c["instructor"] or None,
                "seats": _number_or_text(c["seats"]),
                "meetings": _parse_meetings(c["meetings"]) if c["meetings"] not in ("", "-") else [],
            }
        )
    if not courses:
        raise ValidationFailed(
            "No course rows were found in the Excel file.",
            [{"field": "file", "message": "Add one row per course section under the header row."}],
        )

    completed = []
    for i, r in enumerate(completed_rows):
        if not r or not any(r) or r[0].lower() == "code":
            continue
        rowmap[("completed", len(completed))] = i + 1
        completed.append({"code": r[0], "grade": r[1] if len(r) > 1 else ""})
    return {"program": program, "courses": list(courses.values()), "completed_courses": completed}, rowmap


_FIELD_COLUMN = {
    "code": "Code",
    "title": "Title",
    "credits": "Credits",
    "prerequisites": "Prerequisites",
    "section": "Section",
    "seats": "Seats",
    "meetings": "Meetings",
}
_PATH = re.compile(r"^courses\[(\d+)\](?:\.sections\[(\d+)\])?(?:\.([a-z_]+))?")


def _xlsx_field(field: str, rowmap: dict) -> str:
    """courses[2].sections[0].meetings[0].start -> 'Row 7, Meetings'."""
    m = re.match(r"^completed_courses\[(\d+)\]", field)
    if m and ("completed", int(m.group(1))) in rowmap:
        return f"Completed sheet row {rowmap[('completed', int(m.group(1)))]}"
    m = _PATH.match(field)
    if not m:
        return field
    course, section, attr = int(m.group(1)), m.group(2), m.group(3)
    row = rowmap.get((course, int(section)) if section is not None else (course, None))
    if row is None:
        return field
    column = _FIELD_COLUMN.get(attr or "", "")
    return f"Row {row}, {column}" if column else f"Row {row}"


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


# Database column sizes (app/models.py) – longer text is reported as a field error instead of failing on save.
MAX_LEN = {"program": 120, "title": 200, "category": 60, "section": 10, "instructor": 120, "location": 60}


def _too_long(value, key) -> bool:
    return isinstance(value, str) and len(value.strip()) > MAX_LEN[key]


def _optional_text(value, path: str, label: str, key: str, err) -> str | None:
    """Optional text field (BUG-15): None stays None; anything that is not text is a field error
    instead of reaching the database (where an object or list made the save fail with a 503)."""
    if value is None:
        return None
    if not isinstance(value, str):
        err(path, f"{label} must be text.")
        return None
    value = value.strip()
    if len(value) > MAX_LEN[key]:
        err(path, f"{label} is too long (max {MAX_LEN[key]} characters).")
    return value or None


def _best_grade(a: str, b: str) -> str:
    return a if GRADES.index(a) <= GRADES.index(b) else b  # GRADES runs from best (AA) to worst (FF)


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
        raw_code = c.get("code", "")
        if not isinstance(raw_code, str):
            err(f"{p}.code", "Course code must be text.")
            raw_code = ""
        code = raw_code.strip().upper()
        if not code:
            err(f"{p}.code", "Course code is required.")
        elif not CODE_RE.match(code):
            err(f"{p}.code", f"'{code}' is not a valid course code (e.g. CS201).")
        elif code.replace(" ", "") in seen_codes:
            err(f"{p}.code", f"Duplicate course code '{code}'.")
        code = code.replace(" ", "")
        seen_codes.add(code)

        title = _optional_text(c.get("title"), f"{p}.title", "Course title", "title", err) or ""
        if not title and isinstance(c.get("title"), str | None):
            err(f"{p}.title", "Course title is required.")
        category = _optional_text(c.get("category"), f"{p}.category", "Category", "category", err)

        is_elective = c.get("is_elective", False)
        if is_elective is None:
            is_elective = False
        elif not isinstance(is_elective, bool):  # BUG-17: the text "false" used to count as true
            err(f"{p}.is_elective", "is_elective must be true or false.")

        credits = c.get("credits")
        if credits is not None and (not _is_whole_number(credits) or credits < 0 or credits > 30):
            err(f"{p}.credits", "Credits must be a whole number between 0 and 30.")

        prereqs = []
        for j, pr in enumerate(_as_list(c.get("prerequisites"), f"{p}.prerequisites", errors, "Prerequisites")):
            if isinstance(pr, str):
                pr = {"code": pr}
            if not isinstance(pr, dict) or not isinstance(pr.get("code"), str) or not pr["code"].strip():
                err(f"{p}.prerequisites[{j}]", "Prerequisite must have a course code.")
                continue
            min_grade = str(pr.get("min_grade", "DD")).upper()
            if min_grade not in GRADES:
                err(f"{p}.prerequisites[{j}].min_grade", f"Unknown grade '{min_grade}'.")
            pr_code = pr["code"].strip().upper().replace(" ", "")
            if code and pr_code == code:  # BUG-22: a course cannot require itself
                err(f"{p}.prerequisites[{j}]", f"{code} cannot be its own prerequisite.")
                continue
            prereqs.append({"code": pr_code, "min_grade": min_grade})

        sections = []
        seen_sections = set()
        for k, s in enumerate(_as_list(c.get("sections"), f"{p}.sections", errors, "Sections")):
            sp = f"{p}.sections[{k}]"
            # A section code may be written as text ("01") or a number (1); anything else is an error.
            if not isinstance(s, dict) or not isinstance(s.get("section"), str | int) or isinstance(s["section"], bool):
                err(f"{sp}.section", "Section code is required.")
                continue
            section_code = str(s["section"]).strip()
            if not section_code:
                err(f"{sp}.section", "Section code is required.")
                continue
            if _too_long(section_code, "section"):
                err(f"{sp}.section", f"Section code is too long (max {MAX_LEN['section']} characters).")
            if section_code in seen_sections:  # BUG-22
                err(f"{sp}.section", f"Section {section_code} appears twice in {code or 'this course'}.")
            seen_sections.add(section_code)
            instructor = _optional_text(s.get("instructor"), f"{sp}.instructor", "Instructor name", "instructor", err)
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
                location_errors = len(errors)
                location = _optional_text(m.get("location"), f"{mp}.location", "Location", "location", err)
                if len(errors) > location_errors:
                    ok = False
                if ok:
                    # BUG-11: a section's own meetings must not repeat or overlap each other
                    clash = next(
                        (
                            o
                            for o in meetings
                            if o["day"] == day
                            and to_minutes(start) < to_minutes(o["end"])
                            and to_minutes(o["start"]) < to_minutes(end)
                        ),
                        None,
                    )
                    if clash:
                        err(
                            mp,
                            f"{day} {start}–{end} overlaps this section's other meeting "
                            f"{clash['day']} {clash['start']}–{clash['end']}.",
                        )
                        ok = False
                if ok:
                    meetings.append({"day": day, "start": start, "end": end, "location": location})
            sections.append(
                {
                    "section": section_code,
                    "instructor": instructor,
                    "seats": seats,
                    "meetings": meetings,
                }
            )

        normalised.append(
            {
                "code": code,
                "title": title,
                "credits": credits,
                "is_elective": is_elective is True,
                "category": category,
                "prerequisites": prereqs,
                "sections": sections,
            }
        )

    completed: dict[str, str] = {}
    for i, cc in enumerate(_as_list(doc.get("completed_courses"), "completed_courses", errors, "Completed courses")):
        grade = str(cc.get("grade", "")).upper() if isinstance(cc, dict) else ""
        cc_code = cc.get("code") if isinstance(cc, dict) else None
        if not isinstance(cc_code, str) or not cc_code.strip() or grade not in GRADES:
            err(f"completed_courses[{i}]", "Completed course needs a code and a valid letter grade (AA–FF).")
            continue
        cc_code = cc_code.strip().upper().replace(" ", "")
        # BUG-16: a repeated course (e.g. retaken) keeps its best grade instead of failing the save with a 503.
        completed[cc_code] = _best_grade(completed[cc_code], grade) if cc_code in completed else grade

    program = _optional_text(doc.get("program"), "program", "Program name", "program", err)
    graduation = _graduation(doc.get("graduation"), err)
    if errors:
        raise ValidationFailed("The curriculum is missing required data.", errors)
    result = {
        "program": program,
        "courses": normalised,
        "completed_courses": [{"code": k, "grade": v} for k, v in completed.items()],
    }
    if graduation:
        result["graduation"] = graduation
    return result


MAX_PROGRAM_CREDITS = 400
MAX_REQUIRED_COURSES = 300


def _graduation(value, err) -> dict | None:
    """Optional "graduation": {"required": [...], "elective_credits": 30, "total_credits": 240} (JSON only).

    `required` items are codes ("CS101") or {"code", "title", "credits"} objects – the object form is for courses of
    other terms that are not in this file (the whole programme). Without `required` the file's non-elective courses
    are the required ones."""
    if value is None:
        return None
    if not isinstance(value, dict):
        err("graduation", 'Graduation must be an object like {"required": ["CS101"], "elective_credits": 30}.')
        return None
    out: dict = {}
    for key in ("elective_credits", "total_credits"):
        n = value.get(key)
        if n is None:
            continue
        if isinstance(n, bool) or not isinstance(n, int) or not 0 <= n <= MAX_PROGRAM_CREDITS:
            err(f"graduation.{key}", f"Use a whole number from 0 to {MAX_PROGRAM_CREDITS}.")
        else:
            out[key] = n
    required = value.get("required")
    if required is not None:
        if not isinstance(required, list) or len(required) > MAX_REQUIRED_COURSES:
            err("graduation.required", f"Required courses must be a list of at most {MAX_REQUIRED_COURSES} codes.")
        else:
            items: list[dict] = []
            for i, raw in enumerate(required):
                item = raw if isinstance(raw, dict) else {"code": raw}
                code = item.get("code").strip().upper().replace(" ", "") if isinstance(item.get("code"), str) else ""
                title, credits = item.get("title"), item.get("credits")
                if not CODE_RE.match(code):
                    err(f"graduation.required[{i}]", "Use a course code like CS101.")
                elif any(x["code"] == code for x in items):
                    err(f"graduation.required[{i}]", f"{code} is listed twice.")
                elif title is not None and (not isinstance(title, str) or not title.strip() or len(title) > 200):
                    err(f"graduation.required[{i}].title", "Title must be text of at most 200 characters.")
                elif credits is not None and (
                    isinstance(credits, bool) or not isinstance(credits, int) or not 0 <= credits <= 60
                ):
                    err(f"graduation.required[{i}].credits", "Credits must be a whole number from 0 to 60.")
                else:
                    entry = {"code": code}
                    if title is not None:
                        entry["title"] = title.strip()
                    if credits is not None:
                        entry["credits"] = credits
                    items.append(entry)
            out["required"] = items
    return out or None


def _nul_fields(value, path: str = "") -> list[str]:
    """Paths of every text value containing a NUL (0x00) character – PostgreSQL cannot store them (BUG-13)."""
    if isinstance(value, str):
        return [path or "$"] if "\x00" in value else []
    if isinstance(value, dict):
        return [f for k, v in value.items() for f in _nul_fields(v, f"{path}.{k}" if path else str(k))]
    if isinstance(value, list):
        return [f for i, v in enumerate(value) for f in _nul_fields(v, f"{path}[{i}]")]
    return []


def _reject_nul(doc: dict):
    bad = _nul_fields(doc)
    if bad:
        raise ValidationFailed(
            "The curriculum contains invalid characters.",
            [{"field": f, "message": "NUL characters are not allowed."} for f in bad],
        )


def parse_and_validate(filename: str, content_type: str | None, data: bytes) -> tuple[str, dict]:
    if not data:
        raise ValidationFailed("The uploaded file is empty.", [{"field": "file", "message": "Empty file."}])
    fmt = detect_format(filename, content_type, data)
    if fmt == "XLSX":
        doc, rowmap = parse_xlsx_bytes(data)
        try:
            _reject_nul(doc)
            return fmt, validate_curriculum(doc)
        except ValidationFailed as e:
            e.details = [{"field": _xlsx_field(d["field"], rowmap), "message": d["message"]} for d in e.details]
            raise
    doc = parse_json_bytes(data) if fmt == "JSON" else parse_pdf_bytes(data)
    _reject_nul(doc)
    return fmt, validate_curriculum(doc)
