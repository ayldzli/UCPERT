"""API tests – rename/delete a plan, change password, readiness check (beyond the SRS)."""

import pytest

from app import models

pytestmark = pytest.mark.integration


# ---------- PATCH /plans/{id} ----------


def test_rename_plan_keeps_its_courses_and_status(api, client, student):
    plan = api.new_plan(student, semester="Fall 2026")
    api.add(student, plan, api.section_id(student, "CS201"))
    r = client.patch(f"/plans/{plan}", headers=student, json={"semester": "  Spring 2027 "})
    assert r.status_code == 200
    assert r.json() == {"id": plan, "semester": "Spring 2027", "status": "valid_draft"}
    body = client.get(f"/plans/{plan}", headers=student).json()
    assert body["semester"] == "Spring 2027" and body["course_count"] == 1


@pytest.mark.parametrize("semester, status", [("   ", 400), ("", 400), ("x" * 31, 400)], ids=["blank", "empty", "long"])
def test_rename_plan_validates_the_semester(api, client, student, semester, status):
    plan = api.new_plan(student)
    r = client.patch(f"/plans/{plan}", headers=student, json={"semester": semester})
    assert r.status_code == status and r.json()["details"][0]["field"] == "semester"


def test_rename_or_delete_another_students_plan_is_forbidden(api, client, student):
    plan = api.new_plan(student)
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    assert client.patch(f"/plans/{plan}", headers=other, json={"semester": "Mine"}).status_code == 403
    assert client.delete(f"/plans/{plan}", headers=other).status_code == 403
    assert client.patch("/plans/999999", headers=student, json={"semester": "X"}).status_code == 404
    assert client.delete("/plans/999999", headers=student).status_code == 404


# ---------- DELETE /plans/{id} ----------


def test_delete_plan_removes_it_with_its_sections_and_share_links(api, client, student, db_session):
    api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    keep = api.new_plan(student, semester="Spring 2027")
    api.add(student, plan, api.section_id(student, "CS201"))
    client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"})

    assert client.delete(f"/plans/{plan}", headers=student).status_code == 204

    db_session.expire_all()
    assert db_session.get(models.DraftPlan, plan) is None
    assert db_session.query(models.PlannedSection).count() == 0
    assert db_session.query(models.SharePermission).count() == 0
    assert [p["id"] for p in client.get("/plans", headers=student).json()] == [keep]
    assert client.get(f"/plans/{plan}", headers=student).status_code == 404
    assert db_session.query(models.Course).count() > 0  # the curriculum is untouched


def test_advisors_cannot_use_plan_endpoints(api, client):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    assert client.patch("/plans/1", headers=advisor, json={"semester": "X"}).status_code == 403
    assert client.delete("/plans/1", headers=advisor).status_code == 403


# ---------- POST /auth/password ----------


def change(client, headers, current="Secret123!", new="New-Secret-456"):
    return client.post("/auth/password", headers=headers, json={"current_password": current, "new_password": new})


def test_change_password_ends_other_sessions_and_keeps_this_one(api, client, student):
    other_device = {"Authorization": f"Bearer {api.login().json()['access_token']}"}
    r = change(client, student)
    assert r.status_code == 200 and r.json() == {"message": "Password changed.", "other_sessions_ended": 1}
    assert client.get("/auth/me", headers=student).status_code == 200  # this session stays
    assert client.get("/auth/me", headers=other_device).status_code == 401  # the other one is logged out
    assert api.login().status_code == 401  # old password no longer works
    assert api.login(password="New-Secret-456").status_code == 200


@pytest.mark.parametrize(
    "current, new, status, field",
    [
        ("wrong-pass", "New-Secret-456", 403, "current_password"),
        ("Secret123!", "short", 400, "new_password"),
        ("Secret123!", "Secret123!", 400, "new_password"),
    ],
    ids=["wrong-current", "too-short", "same-as-before"],
)
def test_change_password_errors_change_nothing(api, client, student, current, new, status, field):
    r = change(client, student, current, new)
    assert r.status_code == status and r.json()["details"][0]["field"] == field
    assert api.login().status_code == 200  # old password still works


def test_change_password_wrong_current_is_rate_limited(client, student):
    for _ in range(5):
        assert change(client, student, current="wrong-pass").status_code == 403
    r = change(client, student)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0


def test_change_password_needs_login_and_both_fields(client, student):
    assert client.post("/auth/password", json={"current_password": "a", "new_password": "b"}).status_code == 401
    assert client.post("/auth/password", headers=student, json={"new_password": "x" * 9}).status_code == 400


def test_change_password_is_never_logged(api, client, student, caplog):
    import logging

    logger = logging.getLogger("ucpert")
    logger.addHandler(caplog.handler)
    try:
        change(client, student)
    finally:
        logger.removeHandler(caplog.handler)
    text = " ".join(r.getMessage() for r in caplog.records)
    assert "Password changed user=" in text
    assert "New-Secret-456" not in text and "Secret123!" not in text


# ---------- GET /health/ready ----------


def test_readiness_reports_the_database(client):
    r = client.get("/health/ready")
    assert r.status_code == 200 and r.json() == {"status": "ready", "database": "ok"}


def test_readiness_is_503_when_the_database_is_down(client, monkeypatch):
    import app.database as database

    class Broken:
        def connect(self):
            raise ConnectionError("database down")

    monkeypatch.setattr(database, "engine", Broken())
    r = client.get("/health/ready")
    assert r.status_code == 503 and r.json() == {"status": "not ready", "database": "unreachable"}
    assert "database down" not in r.text
