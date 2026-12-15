"""API tests – what the server writes to its log (beyond the SRS)."""

import logging
import re

import pytest

pytestmark = pytest.mark.integration


@pytest.fixture
def logs(caplog):
    """Capture everything written to the 'ucpert' loggers (they do not propagate to the root logger)."""
    logger = logging.getLogger("ucpert")
    logger.addHandler(caplog.handler)
    caplog.set_level(logging.DEBUG, logger="ucpert")
    yield caplog
    logger.removeHandler(caplog.handler)


def lines(caplog, name=None):
    return [r.getMessage() for r in caplog.records if name is None or r.name == name]


def test_every_request_gets_a_request_id_and_one_log_line(client, logs):
    r = client.get("/health")
    rid = r.headers["X-Request-ID"]
    assert len(rid) == 16
    [line] = lines(logs, "ucpert.request")
    assert re.fullmatch(r"GET /health -> 200 \d+ ms user=-", line)


def test_safe_incoming_request_id_is_kept_unsafe_one_replaced(client):
    assert client.get("/health", headers={"X-Request-ID": "frontend-abc-123"}).headers["X-Request-ID"] == (
        "frontend-abc-123"
    )
    bad = client.get("/health", headers={"X-Request-ID": "x\r\nInjected: yes"}).headers["X-Request-ID"]
    assert bad != "x\r\nInjected: yes" and len(bad) == 16


def test_request_line_names_the_user_by_id_and_never_logs_the_query(api, client, student, logs):
    uid = client.get("/auth/me", headers=student).json()["id"]
    client.get("/courses", params={"q": "private search text"}, headers=student)
    request_lines = lines(logs, "ucpert.request")
    assert any(line.startswith("GET /courses -> 200") and line.endswith(f"user={uid}") for line in request_lines)
    assert not any("private search text" in line for line in lines(logs))


def test_login_events_use_a_pseudonym_never_the_email_or_password(api, logs):
    api.register()
    api.login(password="Wrong-pass-1")
    api.login()
    auth = lines(logs, "ucpert.auth")
    assert any(m.startswith("Account created user=") for m in auth)
    assert any(m.startswith("Login failed acct-") for m in auth)
    assert any(m.startswith("Login ok acct-") for m in auth)
    everything = " ".join(lines(logs))
    assert "ece@std.yildiz.edu.tr" not in everything
    assert "Secret123!" not in everything and "Wrong-pass-1" not in everything


def test_lockout_is_logged_as_a_warning(api, logs):
    api.register()
    for _ in range(6):
        api.login(password="Wrong-pass-1")
    blocked = [r for r in logs.records if r.getMessage().startswith("Login blocked")]
    assert blocked and blocked[0].levelno == logging.WARNING


def test_tokens_never_reach_the_log(api, client, student, logs):
    token = student["Authorization"].split()[1]
    client.get("/plans", headers=student)
    client.post("/auth/logout", headers=student)
    assert token not in " ".join(lines(logs))


def test_upload_events(api, client, logs, sample_curriculum):
    headers = api.headers_for()
    api.upload_json(headers, sample_curriculum)
    api.upload_json(headers, {"courses": []})
    curriculum = lines(logs, "ucpert.curriculum")
    assert any(m.startswith("Upload accepted") and "format=JSON" in m and "courses=12" in m for m in curriculum)
    assert any(m.startswith("Upload rejected") and "missing required data" in m for m in curriculum)
    assert "Introduction to Programming" not in " ".join(lines(logs))  # file contents are never logged


def test_sharing_and_admin_events(api, client, student, admin, logs):
    api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"})
    uid = client.get("/auth/me", headers=student).json()["id"]
    client.delete(f"/admin/users/{uid}", headers=admin)
    assert any(m.startswith(f"Plan shared plan={plan}") for m in lines(logs, "ucpert.sharing"))
    assert any(m.startswith("Admin deleted account") and f"user={uid}" in m for m in lines(logs, "ucpert.admin"))


def test_account_deletion_events(api, client, student, logs):
    uid = client.get("/auth/me", headers=student).json()["id"]
    client.request("DELETE", "/auth/me", headers=student, json={"password": "nope-nope"})
    client.request("DELETE", "/auth/me", headers=student, json={"password": "Secret123!"})
    auth = lines(logs, "ucpert.auth")
    assert f"Account deletion refused (wrong password) user={uid}" in auth
    assert f"Account deleted by its owner user={uid}" in auth


def test_unexpected_error_is_logged_with_trace_and_returns_json_500(client, student, logs, monkeypatch):
    from app.services import plan_service

    def boom(*args):
        raise RuntimeError("something broke")

    monkeypatch.setattr(plan_service, "list_plans", boom)
    r = client.get("/plans", headers=student)
    assert r.status_code == 500
    body = r.json()
    assert body["error"] == "Something went wrong on our side. Please try again."
    assert body["request_id"] == r.headers["X-Request-ID"]
    error = next(rec for rec in logs.records if rec.getMessage().startswith("Unhandled error on GET /plans"))
    assert error.levelno == logging.ERROR and "something broke" in str(error.exc_info[1])
    assert "something broke" not in r.text  # internals stay in the log, not in the response


def test_service_unavailable_is_logged(api, client, student, logs, monkeypatch):
    from sqlalchemy.exc import OperationalError

    from app.services import plan_service

    def db_down(*args):
        from app.services.errors import ServiceUnavailable

        raise ServiceUnavailable("Could not update the plan.") from OperationalError("x", {}, Exception("db down"))

    monkeypatch.setattr(plan_service, "create_plan", db_down)
    assert client.post("/plans", headers=student, json={"semester": "Fall 2026"}).status_code == 503
    warn = [r for r in logs.records if r.getMessage().startswith("Service unavailable: Could not update the plan.")]
    assert warn and warn[0].levelno == logging.WARNING
