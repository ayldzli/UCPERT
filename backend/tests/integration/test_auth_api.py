"""API tests – /auth endpoints (US-01..US-03, FR-01..FR-03, NFR-SEC-01)."""

import pytest

pytestmark = pytest.mark.integration


def test_register_returns_201_without_password(api):
    r = api.register()
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == "ece@std.yildiz.edu.tr" and body["role"] == "student"
    assert "password" not in body and "password_hash" not in body


def test_register_missing_fields_returns_400(client):
    r = client.post("/auth/register", json={"email": "ece@std.yildiz.edu.tr"})
    assert r.status_code == 400
    assert {d["field"] for d in r.json()["details"]} >= {"password", "full_name"}


def test_register_invalid_values_returns_400_with_field_messages(api):
    r = api.register(email="bad-email", password="123")
    assert r.status_code == 400
    assert {d["field"] for d in r.json()["details"]} == {"email", "password"}


def test_register_duplicate_email_returns_409(api):
    api.register()
    r = api.register(email="ECE@std.yildiz.edu.tr")
    assert r.status_code == 409


def test_login_valid_credentials_returns_token(api):
    api.register()
    r = api.login()
    assert r.status_code == 200
    assert r.json()["token_type"] == "bearer" and len(r.json()["access_token"]) > 30


def test_login_wrong_password_returns_401(api):
    api.register()
    r = api.login(password="Wrong-password")
    assert r.status_code == 401
    assert r.json()["error"] == "Incorrect email or password."


def test_protected_endpoint_without_token_returns_401(client):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/courses").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer made-up"}).status_code == 401


def test_logout_ends_session(api, client):
    headers = api.headers_for()
    assert client.get("/auth/me", headers=headers).status_code == 200
    assert client.post("/auth/logout", headers=headers).status_code == 204
    # US-03: after logout a protected page requires login again
    assert client.get("/auth/me", headers=headers).status_code == 401


# ---------- login rate limiting (Backend Step 12) ----------


def test_sixth_failed_login_within_a_minute_returns_429(api):
    # Arrange
    api.register()
    # Act – five wrong passwords are ordinary 401s
    statuses = [api.login(password="Wrong-pass-1").status_code for _ in range(5)]
    blocked = api.login(password="Wrong-pass-1")
    # Assert
    assert statuses == [401] * 5
    assert blocked.status_code == 429
    assert blocked.json() == {"error": "Too many failed login attempts. Try again in a minute."}
    assert 1 <= int(blocked.headers["Retry-After"]) <= 60


def test_correct_password_is_also_refused_while_blocked(api):
    api.register()
    for _ in range(5):
        api.login(password="Wrong-pass-1")
    assert api.login().status_code == 429  # no guessing "around" the block


def test_successful_login_resets_the_counter(api):
    api.register()
    for _ in range(4):
        api.login(password="Wrong-pass-1")
    assert api.login().status_code == 200
    assert [api.login(password="Wrong-pass-1").status_code for _ in range(4)] == [401] * 4


def test_block_is_per_account_not_per_network(api):
    # Two students on the same campus IP: one being blocked must not block the other
    api.register()
    api.register(email="mert@std.yildiz.edu.tr")
    for _ in range(5):
        api.login(password="Wrong-pass-1")
    assert api.login().status_code == 429
    assert api.login(email="mert@std.yildiz.edu.tr").status_code == 200
