"""API tests – POST /curriculum/upload and GET /courses (US-04..US-07, FR-05..FR-09)."""

import io

import pytest

from tests.unit.test_curriculum_parser import make_pdf

pytestmark = pytest.mark.integration


def test_upload_valid_json_returns_201(api, sample_curriculum):
    headers = api.headers_for()
    r = api.upload_json(headers, sample_curriculum)
    assert r.status_code == 201
    assert r.json()["course_count"] == 12 and r.json()["status"] == "active"


def test_upload_valid_pdf_returns_201(api, client):
    headers = api.headers_for()
    pdf = make_pdf(["CS201 | Data Structures | 4 | core | prereq: CS101 | 01 | MON 09:00-09:50 | 35"])
    r = client.post(
        "/curriculum/upload", headers=headers, files={"file": ("curriculum.pdf", io.BytesIO(pdf), "application/pdf")}
    )
    assert r.status_code == 201 and r.json()["format"] == "PDF"


def test_upload_valid_xlsx_returns_201(api, client):
    from tests.unit.test_curriculum_xlsx import ROWS, XLSX, make_xlsx

    headers = api.headers_for()
    r = client.post(
        "/curriculum/upload", headers=headers, files={"file": ("curriculum.xlsx", io.BytesIO(make_xlsx(ROWS)), XLSX)}
    )
    assert r.status_code == 201
    assert r.json()["format"] == "XLSX" and r.json()["course_count"] == 3
    assert client.get("/courses", params={"q": "CS318"}, headers=headers).json()["total"] == 1


def test_upload_invalid_xlsx_returns_400_with_row_numbers(api, client):
    from tests.unit.test_curriculum_xlsx import XLSX, make_xlsx

    rows = [["CS201", "Data Structures", 4, "core", "-", "01", "MON 9am-10am", 35]]
    r = client.post(
        "/curriculum/upload",
        headers=api.headers_for(),
        files={"file": ("curriculum.xlsx", io.BytesIO(make_xlsx(rows)), XLSX)},
    )
    assert r.status_code == 400
    assert {d["field"] for d in r.json()["details"]} == {"Row 2, Meetings"}


def test_upload_unsupported_type_returns_415(api, client):
    headers = api.headers_for()
    r = client.post(
        "/curriculum/upload",
        headers=headers,
        files={
            "file": (
                "plan.docx",
                io.BytesIO(b"PK\x03\x04"),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert r.status_code == 415
    assert ".json, .pdf or .xlsx" in r.json()["error"]


def test_upload_missing_fields_returns_400_and_keeps_previous_curriculum(api, client, sample_curriculum):
    headers = api.headers_for()
    api.upload_json(headers, sample_curriculum)
    bad = {"courses": [{"code": "CS201", "title": ""}]}
    r = api.upload_json(headers, bad)
    assert r.status_code == 400
    assert r.json()["details"][0]["field"] == "courses[0].title"
    # AD-1: the old curriculum stays active
    assert client.get("/courses", headers=headers).json()["total"] == 12


def test_upload_without_file_returns_400(api, client):
    r = client.post("/curriculum/upload", headers=api.headers_for())
    assert r.status_code == 400


def test_upload_requires_login(client, sample_curriculum):
    r = client.post("/curriculum/upload", files={"file": ("c.json", io.BytesIO(b"{}"), "application/json")})
    assert r.status_code == 401


def test_new_upload_supersedes_old_one(api, client, sample_curriculum):
    headers = api.headers_for()
    api.upload_json(headers, sample_curriculum)
    api.upload_json(headers, {"courses": [{"code": "CS999", "title": "Only course"}]})
    body = client.get("/courses", headers=headers).json()
    assert [c["code"] for c in body["items"]] == ["CS999"]


def test_catalogue_lists_courses_with_sections(client, student):
    body = client.get("/courses", headers=student).json()
    cs201 = next(c for c in body["items"] if c["code"] == "CS201")
    assert cs201["credits"] == 4 and len(cs201["sections"]) == 2
    assert cs201["sections"][0]["meetings"][0] == {"day": "MON", "start": "09:00", "end": "09:50", "location": None}


@pytest.mark.parametrize(
    "q, expected", [("cs201", ["CS201"]), ("CS 20", ["CS201"]), ("psych", ["PSY101"]), ("history", ["HIST120"])]
)
def test_search_by_code_or_name(client, student, q, expected):
    body = client.get("/courses", params={"q": q}, headers=student).json()
    assert [c["code"] for c in body["items"]] == expected


def test_search_no_results_message(client, student):
    body = client.get("/courses", params={"q": "astrophysics"}, headers=student).json()
    assert body["total"] == 0 and body["message"] == "No courses match 'astrophysics'."


def test_catalogue_before_upload_returns_404(api, client):
    r = client.get("/courses", headers=api.headers_for())
    assert r.status_code == 404 and "Upload" in r.json()["error"]


def test_students_only_see_their_own_curriculum(api, client, student):
    other = api.headers_for(email="mert@std.yildiz.edu.tr")
    assert client.get("/courses", headers=other).status_code == 404


def test_upload_lifecycle_states_are_stored(api, db_session, sample_curriculum):
    # SDD SM-2: Active -> Superseded on a new upload; an invalid upload is stored as Validation Failed
    # and does not replace the active curriculum (AD-1 "keep existing data").
    from app import models

    headers = api.headers_for()
    api.upload_json(headers, sample_curriculum, filename="first.json")
    api.upload_json(headers, sample_curriculum, filename="second.json")
    api.upload_json(headers, {"courses": [{"code": "CS201", "title": ""}]}, filename="broken.json")

    rows = db_session.query(models.CurriculumUpload).order_by(models.CurriculumUpload.id).all()
    assert [(u.filename, u.status) for u in rows] == [
        ("first.json", "superseded"),
        ("second.json", "active"),
        ("broken.json", "failed"),
    ]
    assert rows[2].error_detail == "The curriculum is missing required data."
