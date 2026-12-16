"""API tests – draft plans, timetable, conflicts, alternatives, prerequisites
(US-08..US-14, FR-10..FR-17, NFR-SEC-02)."""

import pytest

pytestmark = pytest.mark.integration


@pytest.fixture
def plan(api, student):
    return api.new_plan(student)


def test_create_plan_returns_201_empty(client, student):
    r = client.post("/plans", headers=student, json={"semester": "Fall 2026"})
    assert r.status_code == 201 and r.json()["status"] == "empty"


def test_create_plan_missing_semester_returns_400(client, student):
    assert client.post("/plans", headers=student, json={}).status_code == 400


def test_add_section_returns_201_and_updates_timetable(api, student, plan):
    r = api.add(student, plan, api.section_id(student, "CS201"))
    assert r.status_code == 201
    tt = r.json()["plan"]
    assert tt["status"] == "valid_draft" and tt["total_credits"] == 4
    assert [d for d, v in tt["days"].items() if v] == ["MON", "WED", "FRI"]


def test_add_conflicting_section_returns_409_with_details_and_alternative(api, student, plan):
    # Arrange
    api.add(student, plan, api.section_id(student, "MATH221"))
    # Act
    r = api.add(student, plan, api.section_id(student, "PSY101", "01"))
    # Assert
    assert r.status_code == 409
    details = r.json()["details"]
    assert {(c["day"], c["overlap_start"], c["overlap_end"]) for c in details["conflicts"]} == {
        ("TUE", "10:30", "11:00"),
        ("THU", "10:30", "11:00"),
    }
    assert [a["section"] for a in details["alternatives"]] == ["02"]


def test_force_add_conflict_marks_plan_has_conflicts(api, client, student, plan):
    api.add(student, plan, api.section_id(student, "MATH221"))
    r = api.add(student, plan, api.section_id(student, "PSY101", "01"), force=True)
    assert r.status_code == 201
    assert r.json()["plan"]["status"] == "has_conflicts"
    assert all(e["conflict"] for e in r.json()["plan"]["days"]["TUE"])
    report = client.get(f"/plans/{plan}/conflicts", headers=student).json()
    assert len(report["conflicts"]) == 2 and report["conflict_free"] is False


def test_duplicate_section_returns_409(api, student, plan):
    sid = api.section_id(student, "CS201")
    api.add(student, plan, sid)
    r = api.add(student, plan, sid)
    assert r.status_code == 409 and "already in your plan" in r.json()["error"]


def test_second_section_of_same_course_returns_409(api, student, plan):
    api.add(student, plan, api.section_id(student, "PSY101", "01"))
    r = api.add(student, plan, api.section_id(student, "PSY101", "02"))
    assert r.status_code == 409 and "Remove it first" in r.json()["error"]


def test_add_unknown_section_returns_404(api, student, plan):
    assert api.add(student, plan, 999999).status_code == 404


def test_remove_section_updates_conflicts(api, client, student, plan):
    math = api.section_id(student, "MATH221")
    psy = api.section_id(student, "PSY101", "01")
    api.add(student, plan, math)
    api.add(student, plan, psy, force=True)
    assert client.delete(f"/plans/{plan}/sections/{psy}", headers=student).status_code == 204
    report = client.get(f"/plans/{plan}/conflicts", headers=student).json()
    assert report["conflicts"] == [] and report["conflict_free"] is True
    assert client.get(f"/plans/{plan}", headers=student).json()["status"] == "valid_draft"


def test_remove_section_not_in_plan_returns_404(api, client, student, plan):
    assert client.delete(f"/plans/{plan}/sections/12345", headers=student).status_code == 404


def test_missing_meeting_times_are_flagged_not_conflict_free(api, client, student, plan):
    api.add(student, plan, api.section_id(student, "HIST120"))
    report = client.get(f"/plans/{plan}/conflicts", headers=student).json()
    assert report["conflicts"] == []
    assert report["conflict_free"] is False
    assert report["time_unavailable"][0]["course"] == "HIST120"


def test_alternatives_endpoint(api, client, student, plan):
    api.add(student, plan, api.section_id(student, "MATH221"))
    psy01 = api.section_id(student, "PSY101", "01")
    api.add(student, plan, psy01, force=True)
    body = client.get(f"/plans/{plan}/sections/{psy01}/alternatives", headers=student).json()
    assert [a["section"] for a in body["alternatives"]] == ["02"]


def test_alternatives_none_available_message(api, client, student, plan):
    # CS201-02 is full, so CS201-01 has no alternative
    cs = api.section_id(student, "CS201", "01")
    api.add(student, plan, cs)
    body = client.get(f"/plans/{plan}/sections/{cs}/alternatives", headers=student).json()
    assert body["alternatives"] == [] and "No other section of CS201" in body["message"]


def test_prerequisite_warnings(api, client, student, plan):
    api.add(student, plan, api.section_id(student, "CS201"))  # CS101 passed -> OK
    api.add(student, plan, api.section_id(student, "CS341"))  # needs CS201 and MATH221 -> unmet
    body = client.get(f"/plans/{plan}/prerequisites", headers=student).json()
    assert body["all_met"] is False
    assert {(w["course"], w["requires"]) for w in body["warnings"]} == {("CS341", "CS201"), ("CS341", "MATH221")}


def test_other_student_cannot_read_or_edit_plan(api, client, student, plan, sample_curriculum):
    other = api.headers_for(email="mert@std.yildiz.edu.tr")
    api.upload_json(other, sample_curriculum)
    assert client.get(f"/plans/{plan}", headers=other).status_code == 403
    assert client.get(f"/plans/{plan}/conflicts", headers=other).status_code == 403
    assert api.add(other, plan, api.section_id(other, "CS201")).status_code == 403


def test_student_cannot_add_section_from_another_students_curriculum(api, student, plan, sample_curriculum):
    other = api.headers_for(email="mert@std.yildiz.edu.tr")
    api.upload_json(other, sample_curriculum)
    foreign_section = api.section_id(other, "CS201")
    assert api.add(student, plan, foreign_section).status_code == 404


# ---------- GET /plans (Backend Step 6) ----------


def test_list_plans_returns_own_plans_newest_first(api, client, student):
    # Arrange
    first = api.new_plan(student, "Fall 2026")
    second = api.new_plan(student, "Spring 2027")
    api.add(student, first, api.section_id(student, "CS201"))
    # Act
    r = client.get("/plans", headers=student)
    # Assert
    assert r.status_code == 200
    assert r.json() == [
        {
            "id": second,
            "semester": "Spring 2027",
            "status": "empty",
            "course_count": 0,
            "advisor_comment": None,
            "outdated": False,
        },
        {
            "id": first,
            "semester": "Fall 2026",
            "status": "valid_draft",
            "course_count": 1,
            "advisor_comment": None,
            "outdated": False,
        },
    ]


def test_list_plans_empty_for_new_student(api, client):
    headers = api.headers_for(email="new@std.yildiz.edu.tr")
    r = client.get("/plans", headers=headers)
    assert r.status_code == 200 and r.json() == []


def test_list_plans_excludes_other_students(api, client, student, sample_curriculum):
    api.new_plan(student)
    other = api.headers_for(email="mert@std.yildiz.edu.tr")
    assert client.get("/plans", headers=other).json() == []


def test_list_plans_requires_login(client):
    assert client.get("/plans").status_code == 401
