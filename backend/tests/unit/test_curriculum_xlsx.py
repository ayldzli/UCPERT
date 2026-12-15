"""Unit tests – Excel (.xlsx) curriculum parsing (feature beyond the SRS; Backend Steps 14–15).

Workbooks are built in memory with openpyxl, so there are no binary fixture files.
"""

import io
from pathlib import Path

import pytest
from openpyxl import Workbook

from app.services.curriculum_parser import detect_format, parse_and_validate
from app.services.errors import ValidationFailed

pytestmark = pytest.mark.unit

HEADER = ["Code", "Title", "Credits", "Type", "Prerequisites", "Section", "Meetings", "Seats"]
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def make_xlsx(rows, completed=None, before_header=()):
    """rows: data rows under the header. Returns the .xlsx bytes."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Courses"
    for r in before_header:
        ws.append(r)
    ws.append(HEADER)
    for r in rows:
        ws.append(r)
    if completed is not None:
        cs = wb.create_sheet("Completed")
        cs.append(["Code", "Grade"])
        for r in completed:
            cs.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def fields(exc_info):
    return [d["field"] for d in exc_info.value.details]


ROWS = [
    ["CS201", "Data Structures", 4, "core", "CS101", "01", "MON 09:00-09:50; WED 09:00-09:50", 35],
    ["CS201", "Data Structures", 4, "core", "CS101", "02", "TUE 15:00-16:50", 0],
    ["CS318", "Logic Programming", 3, "elective:ai", "CS112, MATH121", "01", "FRI 13:00-15:50", 25],
    ["HIST120", "World History", 3, "elective:social", "-", "01", "-", 9],
]


def test_valid_workbook_is_parsed_and_grouped_by_course():
    # Act
    fmt, data = parse_and_validate(
        "curriculum.xlsx", XLSX, make_xlsx(ROWS, before_header=[["Program", "Computer Eng"]])
    )
    # Assert
    assert fmt == "XLSX"
    assert data["program"] == "Computer Eng"
    by_code = {c["code"]: c for c in data["courses"]}
    assert list(by_code) == ["CS201", "CS318", "HIST120"]
    cs201 = by_code["CS201"]
    assert cs201["credits"] == 4 and [s["section"] for s in cs201["sections"]] == ["01", "02"]
    assert cs201["sections"][0]["meetings"][1] == {"day": "WED", "start": "09:00", "end": "09:50", "location": None}
    assert cs201["sections"][1]["seats"] == 0
    assert by_code["CS318"]["is_elective"] and by_code["CS318"]["category"] == "ai"
    assert [p["code"] for p in by_code["CS318"]["prerequisites"]] == ["CS112", "MATH121"]
    assert by_code["HIST120"]["sections"][0]["meetings"] == [] and by_code["HIST120"]["prerequisites"] == []


def test_numbers_typed_as_decimals_or_text_are_accepted():
    # Excel often stores 4 as 4.0; students may also type "4" as text
    rows = [["CS201", "Data Structures", 4.0, "core", "-", "01", "MON 09:00-09:50", "35"]]
    _, data = parse_and_validate("c.xlsx", XLSX, make_xlsx(rows))
    assert data["courses"][0]["credits"] == 4 and data["courses"][0]["sections"][0]["seats"] == 35


def test_header_does_not_have_to_be_the_first_row_and_empty_rows_are_skipped():
    rows = [ROWS[0], [None] * 8, ROWS[2]]
    _, data = parse_and_validate("c.xlsx", XLSX, make_xlsx(rows, before_header=[["Fall 2026 curriculum"], []]))
    assert [c["code"] for c in data["courses"]] == ["CS201", "CS318"]


def test_completed_sheet_is_read():
    _, data = parse_and_validate("c.xlsx", XLSX, make_xlsx(ROWS[:1], completed=[["CS101", "BB"], ["MATH121", "cc"]]))
    assert data["completed_courses"] == [{"code": "CS101", "grade": "BB"}, {"code": "MATH121", "grade": "CC"}]


def test_errors_name_the_spreadsheet_row_and_column():
    # Arrange – header is row 1, so data rows are 2, 3, 4
    rows = [
        ["CS201", "Data Structures", 4, "core", "-", "01", "MON 09:00-09:50", 35],  # row 2: fine
        ["CS318", "", 3, "core", "-", "01", "FRI 25:00-26:00", 25],  # row 3: no title, bad time
        ["CS201", "Data Structures", 4, "core", "-", "02", "TUE 15:00-16:50", -1],  # row 4: bad seats
    ]
    # Act
    with pytest.raises(ValidationFailed) as e:
        parse_and_validate("c.xlsx", XLSX, make_xlsx(rows))
    # Assert
    assert set(fields(e)) == {"Row 3, Title", "Row 3, Meetings", "Row 4, Seats"}


def test_bad_grade_in_completed_sheet_names_its_row():
    with pytest.raises(ValidationFailed) as e:
        parse_and_validate("c.xlsx", XLSX, make_xlsx(ROWS[:1], completed=[["CS101", "BB"], ["MATH121", "A+"]]))
    assert fields(e) == ["Completed sheet row 3"]


def test_missing_header_row():
    wb = Workbook()
    wb.active.append(["just", "some", "cells"])
    buf = io.BytesIO()
    wb.save(buf)
    with pytest.raises(ValidationFailed, match="No header row"):
        parse_and_validate("c.xlsx", XLSX, buf.getvalue())


def test_header_without_course_rows():
    with pytest.raises(ValidationFailed, match="No course rows"):
        parse_and_validate("c.xlsx", XLSX, make_xlsx([]))


def test_corrupt_file_is_reported_not_crashing():
    with pytest.raises(ValidationFailed, match="could not be read"):
        parse_and_validate("c.xlsx", XLSX, b"PK\x03\x04 definitely not a workbook")


@pytest.mark.parametrize(
    "filename, ctype",
    [("curriculum.xlsx", "application/octet-stream"), ("upload", XLSX), ("CURRICULUM.XLSX", None)],
)
def test_xlsx_detected_by_extension_or_content_type(filename, ctype):
    assert detect_format(filename, ctype, b"PK\x03\x04") == "XLSX"


def test_docx_with_same_zip_signature_is_not_mistaken_for_excel():
    from app.services.errors import UnsupportedFormat

    with pytest.raises(UnsupportedFormat):
        detect_format("plan.docx", "application/octet-stream", b"PK\x03\x04")


def test_excel_template_gives_the_same_curriculum_as_the_json_template():
    # The committed .xlsx template is generated from the JSON template by scripts/make_excel_template.py
    import json
    from pathlib import Path

    docs = Path(__file__).resolve().parents[3] / "docs"
    json_bytes = (docs / "curriculum_template.json").read_bytes()
    xlsx_bytes = (docs / "curriculum_template.xlsx").read_bytes()
    # Act
    _, from_json = parse_and_validate("curriculum_template.json", "application/json", json_bytes)
    _, from_xlsx = parse_and_validate("curriculum_template.xlsx", XLSX, xlsx_bytes)
    # Assert – identical courses, sections, meetings, prerequisites and completed courses.
    # "credit_limits" (the term's credit range) is JSON-only: Excel files have no row for it.
    from_json.pop("credit_limits", None)
    assert from_xlsx == from_json, "docs/curriculum_template.xlsx is out of date: run scripts/make_excel_template.py"
    assert json.loads(json_bytes)["program"] == from_xlsx["program"]


def test_too_many_rows_are_refused_before_reading_them_all(monkeypatch):
    # BUG-26: rows are streamed and capped, so a huge sheet cannot fill the server's memory
    from app.services import curriculum_parser

    monkeypatch.setattr(curriculum_parser, "MAX_XLSX_ROWS", 3)
    data = make_xlsx(ROWS)  # header + 4 rows
    with pytest.raises(ValidationFailed, match="too many rows"):
        parse_and_validate("c.xlsx", XLSX, data)


def test_xml_attacks_are_blocked_by_defusedxml():
    import openpyxl.xml

    assert openpyxl.xml.DEFUSEDXML is True  # openpyxl only defends against entity expansion with defusedxml


def test_frontend_download_templates_are_copies_of_the_docs_templates():
    root = Path(__file__).resolve().parents[3]
    for name in ("curriculum_template.json", "curriculum_template.xlsx"):
        docs_copy = (root / "docs" / name).read_bytes()
        frontend_copy = (root / "frontend" / "public" / "templates" / name).read_bytes()
        assert frontend_copy == docs_copy, (
            f"frontend/public/templates/{name} is out of date: run scripts/make_excel_template.py"
        )
