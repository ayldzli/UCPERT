"""API tests – admin accounts and the admin endpoints (beyond the SRS)."""

import pytest

from app import models

pytestmark = pytest.mark.integration

ADMIN_ENDPOINTS = [
    ("get", "/admin/stats"),
    ("get", "/admin/users"),
    ("get", "/admin/users/1"),
    ("post", "/admin/users"),
    ("delete", "/admin/users/1"),
    ("post", "/admin/users/1/logout"),
    ("get", "/admin/audit"),
]


def call(client, method, path, headers=None):
    body = {"email": "x@y.zz", "password": "Secret123!", "full_name": "X"} if method == "post" else None
    return client.request(method.upper(), path, headers=headers, json=body)


# ---------- who may use the admin endpoints ----------


@pytest.mark.parametrize("method, path", ADMIN_ENDPOINTS)
def test_admin_endpoints_need_login(client, method, path):
    assert call(client, method, path).status_code == 401


@pytest.mark.parametrize("method, path", ADMIN_ENDPOINTS)
def test_students_and_advisors_get_403_on_admin_endpoints(api, client, method, path):
    student = api.headers_for()
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    for headers in (student, advisor):
        r = call(client, method, path, headers)
        assert r.status_code == 403, (headers, r.text)
        assert r.json()["error"] == "This action is only available to administrators."


def test_nobody_can_register_as_admin(api):
    r = api.register(email="evil@yildiz.edu.tr", role="admin")
    assert r.status_code == 400 and r.json()["details"][0]["field"] == "role"


def test_admin_cannot_use_student_endpoints(client, admin):
    assert client.get("/plans", headers=admin).status_code == 403


# ---------- reading ----------


def test_list_users_with_counts_filter_search_and_paging(api, client, admin, student):
    api.headers_for(email="hoca@yildiz.edu.tr", role="advisor", full_name="Dr. Aydin")
    api.new_plan(student)

    body = client.get("/admin/users", headers=admin).json()
    assert body["total"] == 3
    ece = next(u for u in body["items"] if u["email"] == "ece@std.yildiz.edu.tr")
    assert ece["role"] == "student" and ece["plan_count"] == 1 and ece["upload_count"] == 1
    assert "password_hash" not in ece

    assert [u["email"] for u in client.get("/admin/users?role=advisor", headers=admin).json()["items"]] == [
        "hoca@yildiz.edu.tr"
    ]
    assert client.get("/admin/users?q=AYDIN", headers=admin).json()["total"] == 1
    assert client.get("/admin/users?q=21011001", headers=admin).json()["total"] == 1  # student number
    assert client.get("/admin/users?q=%25", headers=admin).json()["total"] == 0  # '%' is literal
    page = client.get("/admin/users?limit=2&offset=2", headers=admin).json()
    assert page["total"] == 3 and len(page["items"]) == 1
    assert client.get("/admin/users?role=root", headers=admin).status_code == 400


def test_user_detail_and_404(api, client, admin, student):
    plan = api.new_plan(student, semester="Fall 2026")
    uid = client.get("/auth/me", headers=student).json()["id"]
    d = client.get(f"/admin/users/{uid}", headers=admin).json()
    assert d["plans"] == [{"id": plan, "semester": "Fall 2026", "status": "empty"}]
    assert d["active_sessions"] == 1
    assert client.get("/admin/users/999999", headers=admin).status_code == 404


def test_stats(api, client, admin, student):
    api.new_plan(student)
    api.upload_json(student, {"courses": []})  # a failed upload
    s = client.get("/admin/stats", headers=admin).json()
    assert s["users"] == {"total": 2, "admin": 1, "student": 1}
    assert s["curriculum_uploads"] == {"active": 1, "failed": 1}
    assert s["plans"] == {"empty": 1} and s["active_share_links"] == 0


# ---------- changing ----------


def test_admin_creates_an_advisor_who_can_log_in(api, client, admin):
    r = client.post(
        "/admin/users",
        headers=admin,
        json={"email": "Hoca@Yildiz.edu.tr", "password": "Secret123!", "full_name": "Dr. Aydin", "role": "advisor"},
    )
    assert r.status_code == 201 and r.json()["role"] == "advisor" and r.json()["email"] == "hoca@yildiz.edu.tr"
    assert api.login(email="hoca@yildiz.edu.tr").status_code == 200  # no advisor code needed


@pytest.mark.parametrize(
    "body, status, field",
    [
        ({"role": "admin"}, 400, "role"),
        ({"email": "not-an-email"}, 400, "email"),
        ({"password": "short"}, 400, "password"),
    ],
)
def test_create_user_rejects_admins_and_bad_details_without_audit(client, admin, body, status, field):
    data = {"email": "new@yildiz.edu.tr", "password": "Secret123!", "full_name": "New", "role": "advisor", **body}
    r = client.post("/admin/users", headers=admin, json=data)
    assert r.status_code == status and r.json()["details"][0]["field"] == field
    assert client.get("/admin/audit", headers=admin).json()["total"] == 0  # failed attempts leave no audit row


def test_create_user_with_taken_email_is_409(api, client, admin):
    api.register()
    data = {"email": "ece@std.yildiz.edu.tr", "password": "Secret123!", "full_name": "Copy", "role": "student"}
    assert client.post("/admin/users", headers=admin, json=data).status_code == 409


def test_admin_deletes_a_student_with_all_data_and_it_is_audited(api, client, admin, student, db_session):
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    uid = client.get("/auth/me", headers=student).json()["id"]

    assert client.delete(f"/admin/users/{uid}", headers=admin).status_code == 204

    db_session.expire_all()
    assert db_session.get(models.User, uid) is None
    assert db_session.query(models.DraftPlan).count() == 0 and db_session.query(models.Course).count() == 0
    assert client.get("/auth/me", headers=student).status_code == 401
    entry = client.get("/admin/audit", headers=admin).json()["items"][0]
    assert (entry["admin"], entry["action"], entry["target"]) == (
        "admin@yildiz.edu.tr",
        "delete_user",
        "ece@std.yildiz.edu.tr",
    )
    assert client.delete(f"/admin/users/{uid}", headers=admin).status_code == 404


def test_admin_cannot_delete_or_log_out_itself_or_other_admins(api, client, admin, db_session):
    from app.services.auth_service import AuthService, SessionRepository, UserRepository

    me = client.get("/auth/me", headers=admin).json()["id"]
    other = AuthService(UserRepository(db_session), SessionRepository(db_session)).register(
        "admin2@yildiz.edu.tr", "Secret123!", "Second Admin", role="admin", trusted=True
    )
    for target in (me, other.id):
        assert client.delete(f"/admin/users/{target}", headers=admin).status_code == 403
        assert client.post(f"/admin/users/{target}/logout", headers=admin).status_code == 403
    assert client.get("/admin/audit", headers=admin).json()["total"] == 0


def test_admin_force_logout_ends_all_sessions(api, client, admin):
    first = api.headers_for()
    second_token = api.login().json()["access_token"]
    uid = client.get("/auth/me", headers=first).json()["id"]

    r = client.post(f"/admin/users/{uid}/logout", headers=admin)
    assert r.status_code == 200 and r.json() == {"ended_sessions": 2}
    assert client.get("/auth/me", headers=first).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {second_token}"}).status_code == 401
    assert api.login().status_code == 200  # the account itself still works
    assert client.get("/admin/audit", headers=admin).json()["items"][0]["action"] == "logout_user"


def test_audit_log_survives_when_the_admin_deletes_their_own_account(api, client, admin, db_session):
    uid = client.get("/auth/me", headers=api.headers_for()).json()["id"]
    client.delete(f"/admin/users/{uid}", headers=admin)
    assert client.request("DELETE", "/auth/me", headers=admin, json={"password": "Secret123!"}).status_code == 204
    db_session.expire_all()
    rows = db_session.query(models.AdminAction).all()
    assert [(r.admin_id, r.admin_email, r.action) for r in rows] == [(None, "admin@yildiz.edu.tr", "delete_user")]
