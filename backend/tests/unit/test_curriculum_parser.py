"""Unit tests – Curriculum parser/validator (FR-05, FR-06, NFR-REL-03, NFR-USA-03)."""

import copy
import io
import json

import pytest

from app.services.curriculum_parser import parse_and_validate, validate_curriculum
from app.services.errors import UnsupportedFormat, ValidationFailed

pytestmark = pytest.mark.unit


def fields(exc_info):
    return {d["field"] for d in exc_info.value.details}


def make_pdf(lines: list[str]) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    y = 800
    for line in lines:
        c.drawString(30, y, line)
        y -= 16
    c.save()
    return buf.getvalue()


def test_valid_json_is_parsed_and_normalised(sample_curriculum):
    # Act
    fmt, data = parse_and_validate("curriculum.json", "application/json", json.dumps(sample_curriculum).encode())
    # Assert
    assert fmt == "JSON"
    assert len(data["courses"]) == 12
    cs341 = next(c for c in data["courses"] if c["code"] == "CS341")
    assert cs341["prerequisites"] == [{"code": "CS201", "min_grade": "DD"}, {"code": "MATH221", "min_grade": "DD"}]
    assert data["completed_courses"][0] == {"code": "CS101", "grade": "BB"}


@pytest.mark.parametrize(
    "filename, ctype",
    [
        ("plan.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        ("notes.txt", "text/plain"),
        ("image.png", "image/png"),
    ],
)
def test_unsupported_file_type_is_rejected(filename, ctype):
    with pytest.raises(UnsupportedFormat) as e:
        parse_and_validate(filename, ctype, b"some bytes")
    assert "Please upload a .json, .pdf or .xlsx" in e.value.message


def test_empty_file_is_rejected():
    with pytest.raises(ValidationFailed, match="empty"):
        parse_and_validate("c.json", "application/json", b"")


def test_malformed_json_reports_read_error():
    with pytest.raises(ValidationFailed, match="could not be read"):
        parse_and_validate("c.json", "application/json", b'{"courses": [')


def test_missing_courses_list():
    with pytest.raises(ValidationFailed) as e:
        validate_curriculum({"program": "X"})
    assert fields(e) == {"courses"}


def test_reports_every_problem_with_its_location(sample_curriculum):
    # Arrange – break several things at once
    doc = copy.deepcopy(sample_curriculum)
    doc["courses"][0]["title"] = ""
    doc["courses"][1]["code"] = "not a code"
    doc["courses"][2]["sections"][0]["meetings"][0]["start"] = "25:00"
    doc["courses"][3]["sections"][0]["meetings"][0].update(start="11:00", end="10:00")
    doc["courses"][4]["sections"][0]["meetings"][0]["day"] = "FUNDAY"
    doc["courses"][5]["credits"] = -3
    doc["courses"].append(copy.deepcopy(doc["courses"][6]))  # duplicate CS341
    # Act
    with pytest.raises(ValidationFailed) as e:
        validate_curriculum(doc)
    # Assert – each error points at the exact field so the student can fix the file
    assert {
        "courses[0].title",
        "courses[1].code",
        "courses[2].sections[0].meetings[0].start",
        "courses[3].sections[0].meetings[0]",
        "courses[4].sections[0].meetings[0].day",
        "courses[5].credits",
        "courses[12].code",
    } <= fields(e)


def test_bad_completed_course_grade(sample_curriculum):
    sample_curriculum["completed_courses"].append({"code": "CS999", "grade": "A+"})
    with pytest.raises(ValidationFailed) as e:
        validate_curriculum(sample_curriculum)
    assert fields(e) == {"completed_courses[3]"}


def test_section_without_meetings_is_allowed(sample_curriculum):
    data = validate_curriculum(sample_curriculum)
    hist = next(c for c in data["courses"] if c["code"] == "HIST120")
    assert hist["sections"][0]["meetings"] == []


def test_pdf_layout_is_parsed():
    # Arrange
    pdf = make_pdf(
        [
            "PROGRAM: Computer Engineering",
            "CODE | Title | Credits | Type | Prerequisites | Section | Meetings | Seats",
            "CS201 | Data Structures | 4 | core | prereq: CS101 | 01 | MON 09:00-09:50; WED 09:00-09:50 | 35",
            "CS201 | Data Structures | 4 | core | prereq: CS101 | 02 | TUE 15:00-16:50 | 0",
            "CS318 | Logic Programming | 3 | elective:ai | prereq: CS112, MATH121 | 01 | FRI 13:00-15:50 | 25",
            "HIST120 | World History | 3 | elective:social | prereq: - | 01 | - | 9",
        ]
    )
    # Act
    fmt, data = parse_and_validate("curriculum.pdf", "application/pdf", pdf)
    # Assert
    assert fmt == "PDF"
    assert data["program"] == "Computer Engineering"
    by_code = {c["code"]: c for c in data["courses"]}
    assert len(by_code["CS201"]["sections"]) == 2
    assert by_code["CS201"]["sections"][0]["meetings"][1] == {
        "day": "WED",
        "start": "09:00",
        "end": "09:50",
        "location": None,
    }
    assert by_code["CS318"]["is_elective"] and by_code["CS318"]["category"] == "ai"
    assert [p["code"] for p in by_code["CS318"]["prerequisites"]] == ["CS112", "MATH121"]
    assert by_code["HIST120"]["sections"][0]["meetings"] == []


def test_pdf_with_bad_time_is_reported():
    pdf = make_pdf(["CS201 | Data Structures | 4 | core | prereq: - | 01 | MON 9am-10am | 35"])
    with pytest.raises(ValidationFailed) as e:
        parse_and_validate("c.pdf", "application/pdf", pdf)
    assert any("meetings[0]" in f for f in fields(e))


def test_pdf_without_course_rows():
    with pytest.raises(ValidationFailed, match="No course rows"):
        parse_and_validate("c.pdf", "application/pdf", make_pdf(["Just a cover page"]))


def test_corrupt_pdf_is_reported_not_crashing():
    with pytest.raises(ValidationFailed, match="could not be read"):
        parse_and_validate("c.pdf", "application/pdf", b"%PDF-1.4 garbage that is not a pdf")
