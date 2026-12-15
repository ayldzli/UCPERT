"""API tests – department curricula: admin upload/replace/delete, students list + select (copy-on-select),
completed courses typed in on the Curriculum page. All beyond the SRS."""

import io
import json

import pytest

from app import models

pytestmark = pytest.mark.integration


def _file(doc: dict, name="dept.json"):
    return {"file": (name, io.BytesIO(json.dumps(doc).encode()), "application/json")}


def _meta(**overrides):
    meta = {
        "university": "Sample University",
        "department": "Computer Engineering",
        "term": "2026-2027 Fall",
        "source": "Typed from the public course page, 15 Dec 2026",
    }
    return {**meta, **overrides}


@pytest.fixture
def catalog(client, admin, sample_curriculum):
    r = client.post("/admin/catalogs", headers=admin, data=_meta(), files=_file(sample_curriculum))
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
def new_student(api):
    """A logged-in student without any curriculum."""
    return api.headers_for(email="selin@std.yildiz.edu.tr")


# ---------- admin ----------


def test_admin_creates_a_department_curriculum_without_personal_data(catalog, db_session):
    assert catalog["university"] == "Sample University" and catalog["course_count"] == 12
    assert catalog["source"].startswith("Typed from")
    # the sample has 1 completed course list (3 rows) and instructor names – both dropped from the shared copy
    assert catalog["removed"]["completed_courses"] == 3 and catalog["removed"]["instructors"] > 0
    stored = json.loads(db_session.get(models.CatalogCurriculum, catalog["id"]).content)
    assert stored["completed_courses"] == []
    assert all(s["instructor"] is None for c in stored["courses"] for s in c["sections"])


def test_admin_create_is_audited(client, admin, catalog):
    items = client.get("/admin/audit", headers=admin).json()["items"]
    assert items[0]["action"] == "create_catalog" and "Sample University" in items[0]["details"]


@pytest.mark.parametrize(
    "field, value, message",
    [
        ("university", "   ", "University is required."),
        ("department", "", "Department is required."),
        ("term", "x" * 31, "Use at most 30 characters."),
        ("source", "y" * 301, "Use at most 300 characters."),
    ],
)
def test_admin_create_validates_the_details(client, admin, sample_curriculum, field, value, message):
    r = client.post("/admin/catalogs", headers=admin, data=_meta(**{field: value}), files=_file(sample_curriculum))
    assert r.status_code == 400
    assert {"field": field, "message": message} in r.json()["details"]


def test_admin_create_rejects_a_broken_file_with_the_usual_field_errors(client, admin):
    r = client.post("/admin/catalogs", headers=admin, data=_meta(), files=_file({"courses": []}))
    assert r.status_code == 400 and r.json()["details"][0]["field"] == "courses"


def test_same_university_department_and_term_twice_is_409(client, admin, catalog, sample_curriculum):
    r = client.post(
        "/admin/catalogs",
        headers=admin,
        data=_meta(university="sample university", term="2026-2027 FALL"),
        files=_file(sample_curriculum),
    )
    assert r.status_code == 409
    assert (
        client.post(
            "/admin/catalogs", headers=admin, data=_meta(term="2027-2028 Fall"), files=_file(sample_curriculum)
        ).status_code
        == 201
    )


def test_only_admins_manage_department_curricula(client, api, student, catalog, sample_curriculum):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    for headers in (student, advisor):
        assert client.get("/admin/catalogs", headers=headers).status_code == 403
        assert (
            client.post(
                "/admin/catalogs", headers=headers, data=_meta(term="X"), files=_file(sample_curriculum)
            ).status_code
            == 403
        )
        assert client.delete(f"/admin/catalogs/{catalog['id']}", headers=headers).status_code == 403
    assert client.get("/admin/catalogs").status_code == 401


# ---------- students: list + select ----------


def test_any_logged_in_user_lists_department_curricula(client, api, new_student, catalog):
    body = client.get("/catalogs", headers=new_student).json()
    assert [c["id"] for c in body] == [catalog["id"]]
    assert set(body[0]) == {"id", "university", "department", "term", "program", "course_count", "source", "updated_at"}
    assert client.get("/catalogs").status_code == 401


def test_selecting_copies_the_curriculum_like_an_upload(client, new_student, catalog):
    r = client.post("/curriculum/select", headers=new_student, json={"catalog_id": catalog["id"]})
    assert r.status_code == 201
    body = r.json()
    assert body["format"] == "CATALOG" and body["course_count"] == 12 and body["completed_course_count"] == 0
    assert body["catalog"]["id"] == catalog["id"] and body["catalog"]["update_available"] is False
    active = client.get("/curriculum/active", headers=new_student).json()
    assert active["filename"] == "Sample University – Computer Engineering (2026-2027 Fall)"
    assert active["catalog"]["department"] == "Computer Engineering"
    # the copy works with everything else: search, plans, conflicts
    courses = client.get("/courses?q=MATH221", headers=new_student).json()["items"]
    assert courses[0]["sections"][0]["instructor"] is None


def test_selected_curriculum_drives_the_planner_and_conflicts(api, client, new_student, catalog):
    client.post("/curriculum/select", headers=new_student, json={"catalog_id": catalog["id"]})
    plan = api.new_plan(new_student)
    assert api.add(new_student, plan, api.section_id(new_student, "MATH221")).status_code == 201
    assert api.add(new_student, plan, api.section_id(new_student, "PSY101")).status_code == 409


def test_selecting_keeps_completed_courses_and_supersedes_the_upload(api, client, student, catalog):
    before = client.get("/curriculum/completed", headers=student).json()["items"]
    assert len(before) == 3
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    client.post("/curriculum/select", headers=student, json={"catalog_id": catalog["id"]})
    assert client.get("/curriculum/completed", headers=student).json()["items"] == before
    assert client.get(f"/plans/{plan}", headers=student).json()["outdated_section_ids"]  # old copy replaced


def test_selecting_an_unknown_curriculum_is_404_and_advisors_cannot_select(client, api, new_student):
    assert client.post("/curriculum/select", headers=new_student, json={"catalog_id": 999}).status_code == 404
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    assert client.post("/curriculum/select", headers=advisor, json={"catalog_id": 1}).status_code == 403
    assert client.post("/curriculum/select", headers=new_student, json={"catalog_id": 0}).status_code == 400


def test_uploaded_file_has_no_catalog(client, student):
    assert client.get("/curriculum/active", headers=student).json()["catalog"] is None


# ---------- admin replace / delete, seen by students ----------


def test_replacing_offers_an_update_to_students_who_selected_it(client, admin, new_student, catalog, sample_curriculum):
    client.post("/curriculum/select", headers=new_student, json={"catalog_id": catalog["id"]})
    smaller = {**sample_curriculum, "courses": sample_curriculum["courses"][:5]}
    r = client.put(
        f"/admin/catalogs/{catalog['id']}", headers=admin, data={"source": "Updated list"}, files=_file(smaller)
    )
    assert r.status_code == 200 and r.json()["course_count"] == 5 and r.json()["source"] == "Updated list"
    active = client.get("/curriculum/active", headers=new_student).json()
    assert active["course_count"] == 12 and active["catalog"]["update_available"] is True
    again = client.post("/curriculum/select", headers=new_student, json={"catalog_id": catalog["id"]}).json()
    assert again["course_count"] == 5 and again["catalog"]["update_available"] is False
    listed = client.get("/admin/catalogs", headers=admin).json()
    assert listed[0]["students"] == 1


def test_deleting_keeps_the_students_copy(client, admin, new_student, catalog):
    client.post("/curriculum/select", headers=new_student, json={"catalog_id": catalog["id"]})
    assert client.delete(f"/admin/catalogs/{catalog['id']}", headers=admin).status_code == 204
    active = client.get("/curriculum/active", headers=new_student).json()
    assert active["course_count"] == 12
    assert active["catalog"] == {"id": None, "removed": True, "update_available": False}
    assert client.get("/catalogs", headers=new_student).json() == []
    assert client.delete(f"/admin/catalogs/{catalog['id']}", headers=admin).status_code == 404


# ---------- completed courses ----------


def test_completed_courses_list_titles_and_grades(client, student):
    body = client.get("/curriculum/completed", headers=student).json()
    assert body["grades"] == ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"]
    by_code = {c["code"]: c for c in body["items"]}
    assert by_code["CS101"] == {"code": "CS101", "grade": "BB", "title": "Introduction to Programming"}
    assert by_code["MATH121"]["title"] is None  # not in this term's curriculum


def test_typed_in_completed_courses_replace_the_list_and_drive_prerequisites(api, client, new_student, catalog):
    client.post("/curriculum/select", headers=new_student, json={"catalog_id": catalog["id"]})
    plan = api.new_plan(new_student)
    api.add(new_student, plan, api.section_id(new_student, "CS201"))  # requires CS101
    assert client.get(f"/plans/{plan}/prerequisites", headers=new_student).json()["all_met"] is False
    r = client.put(
        "/curriculum/completed", headers=new_student, json={"courses": [{"code": " cs 101 ", "grade": "bb"}]}
    )
    assert r.status_code == 200
    assert r.json()["items"] == [{"code": "CS101", "grade": "BB", "title": "Introduction to Programming"}]
    assert client.get(f"/plans/{plan}/prerequisites", headers=new_student).json()["all_met"] is True
    assert client.put("/curriculum/completed", headers=new_student, json={"courses": []}).json()["items"] == []


def test_completed_courses_report_every_bad_row(client, new_student):
    r = client.put(
        "/curriculum/completed",
        headers=new_student,
        json={
            "courses": [
                {"code": "CS101", "grade": "BB"},
                {"code": "cs101", "grade": "AA"},
                {"code": "not a code", "grade": "A+"},
            ]
        },
    )
    assert r.status_code == 400
    assert r.json()["details"] == [
        {"field": "courses[1].code", "message": "CS101 is listed twice."},
        {"field": "courses[2].code", "message": "Use a course code like CS101 or BLM1011."},
        {"field": "courses[2].grade", "message": "Choose a letter grade from AA to FF."},
    ]
    assert client.get("/curriculum/completed", headers=new_student).json()["items"] == []


def test_completed_courses_are_for_students_only(client, api):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    assert client.get("/curriculum/completed", headers=advisor).status_code == 403
    assert client.put("/curriculum/completed", json={"courses": []}).status_code == 401


def test_load_script_adds_then_replaces_the_shipped_curricula(db_session, monkeypatch, capsys):
    import scripts.load_catalogs as loader

    class _Session:  # the script opens its own session; give it the test one
        def __enter__(self):
            return db_session

        def __exit__(self, *exc):
            return False

    monkeypatch.setattr(loader, "SessionLocal", _Session)
    monkeypatch.setattr(loader.Base.metadata, "create_all", lambda bind: None)
    assert loader.main() == 0
    assert loader.main() == 0
    out = capsys.readouterr().out
    assert out.count("Added") == out.count("Replaced") >= 2
    names = {(c.university, c.term) for c in db_session.query(models.CatalogCurriculum)}
    assert ("UCPERT Sample University", "2026-2027 Spring") in names
    assert ("Yıldız Teknik Üniversitesi", "2026-2027 Bahar") in names
