"""API tests – deleting your own account (DELETE /auth/me), a feature beyond the SRS."""

import pytest

from app import models

pytestmark = pytest.mark.integration


def delete_me(client, headers, password="Secret123!"):
    return client.request("DELETE", "/auth/me", headers=headers, json={"password": password})


def counts(db):
    return {
        m.__tablename__: db.query(m).count()
        for m in (
            models.User,
            models.SessionToken,
            models.CurriculumUpload,
            models.Course,
            models.CourseSection,
            models.TimeSlot,
            models.PrerequisiteRule,
            models.CompletedCourse,
            models.DraftPlan,
            models.PlannedSection,
            models.SharePermission,
        )
    }


def test_delete_account_removes_the_user_and_all_their_data(api, client, student, db_session):
    # Arrange – a student with curriculum, completed courses, a plan and a share link; plus a second student
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"})
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    api.upload_json(other, {"courses": [{"code": "CS101", "title": "Intro"}]})
    other_plan = api.new_plan(other)

    # Act
    r = delete_me(client, student)

    # Assert – the account and everything it owned is gone …
    assert r.status_code == 204
    db_session.expire_all()
    left = counts(db_session)
    assert left["users"] == 2  # advisor + other student
    assert db_session.query(models.User).filter_by(email="ece@std.yildiz.edu.tr").first() is None
    assert left["share_permissions"] == 0 and left["completed_courses"] == 0
    assert left["curriculum_uploads"] == 1 and left["courses"] == 1  # only the other student's
    assert left["draft_plans"] == 1 and left["planned_sections"] == 0
    # … the old token and password no longer work, the advisor's inbox is empty …
    assert client.get("/auth/me", headers=student).status_code == 401
    assert api.login().status_code == 401
    assert client.get("/shared", headers=advisor).json() == []
    # … other users are untouched, and the email can be used again
    assert client.get(f"/plans/{other_plan}", headers=other).status_code == 200
    assert api.register().status_code == 201


def test_wrong_password_deletes_nothing(api, client, student, db_session):
    before = counts(db_session)
    r = delete_me(client, student, password="not-my-password")
    assert r.status_code == 403
    assert r.json()["details"] == [{"field": "password", "message": "Enter your current password to confirm."}]
    db_session.expire_all()
    assert counts(db_session) == before
    assert client.get("/auth/me", headers=student).status_code == 200  # still logged in (403, not 401)


def test_password_is_required_and_login_is_required(client, student):
    assert client.request("DELETE", "/auth/me", headers=student, json={}).status_code == 400
    assert client.request("DELETE", "/auth/me", json={"password": "Secret123!"}).status_code == 401


def test_repeated_wrong_passwords_are_rate_limited(client, student):
    for _ in range(5):
        assert delete_me(client, student, password="wrong-pass").status_code == 403
    r = delete_me(client, student)  # even the right password is refused while blocked
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0
    assert client.get("/auth/me", headers=student).status_code == 200


def test_advisor_can_delete_their_account_and_shares_disappear(api, client, student):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"})
    assert delete_me(client, advisor).status_code == 204
    assert client.get(f"/plans/{plan}/shares", headers=student).json() == []
    body = client.get(f"/plans/{plan}", headers=student)
    assert body.status_code == 200  # the student's plan stays …
    assert body.json()["status"] == "valid_draft"  # … and is no longer "Shared" with nobody
