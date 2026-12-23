"""API tests – forgot password and email verification (beyond the SRS)."""

import re
from datetime import timedelta

import pytest

from app import config, models
from app.models import utcnow
from app.services import account_recovery_service as recovery
from app.services import mailer

pytestmark = pytest.mark.integration

EMAIL = "ece@std.yildiz.edu.tr"


def _link(msg, path: str) -> str:
    body = msg.get_content()
    m = re.search(rf"{re.escape(config.FRONTEND_URL)}/{path}\?token=([A-Za-z0-9_-]+)", body)
    assert m, body
    return m.group(1)


def _auth(api, email):
    return {"Authorization": f"Bearer {api.login(email=email).json()['access_token']}"}


def _request_reset(client, email=EMAIL):
    return client.post("/auth/password-reset/request", json={"email": email})


# ---------- password reset ----------


def test_reset_email_link_sets_a_new_password_and_ends_every_session(api, client, student, db_session):
    mailer.SENT.clear()
    r = _request_reset(client, "  ECE@std.yildiz.edu.tr ")
    assert r.status_code == 202
    assert len(mailer.SENT) == 1 and mailer.SENT[0]["To"] == EMAIL
    assert mailer.SENT[0]["Subject"] == "Reset your UCPERT password"
    token = _link(mailer.SENT[0], "reset-password")
    r = client.post("/auth/password-reset/confirm", json={"token": token, "new_password": "Fresh-Start-2027"})
    assert r.status_code == 200
    assert client.get("/auth/me", headers=student).status_code == 401  # old session ended
    assert client.post("/auth/login", json={"email": EMAIL, "password": "Secret123!"}).status_code == 401
    assert client.post("/auth/login", json={"email": EMAIL, "password": "Fresh-Start-2027"}).status_code == 200
    # one use only
    again = client.post("/auth/password-reset/confirm", json={"token": token, "new_password": "Another-Pass-99"})
    assert again.status_code == 400 and again.json()["details"][0]["field"] == "token"


def test_reset_answer_says_how_long_the_link_works(client, student):
    body = _request_reset(client).json()
    assert body["expires_minutes"] == config.PASSWORD_RESET_MINUTES
    # the same for an unknown address, so the answer still reveals nothing
    assert _request_reset(client, "nobody@std.yildiz.edu.tr").json() == body


def test_reset_clears_earlier_failed_logins(client, student):
    for _ in range(config.LOGIN_RATE_LIMIT):
        client.post("/auth/login", json={"email": EMAIL, "password": "wrong-guess-1"})
    blocked = client.post("/auth/login", json={"email": EMAIL, "password": "Secret123!"})
    assert blocked.status_code == 429  # locked out by the failed tries
    mailer.SENT.clear()
    _request_reset(client)
    token = _link(mailer.SENT[0], "reset-password")
    assert (
        client.post(
            "/auth/password-reset/confirm", json={"token": token, "new_password": "Fresh-Start-2027"}
        ).status_code
        == 200
    )
    # the owner proved they control the email: the new password works at once, without waiting for the lockout
    assert client.post("/auth/login", json={"email": EMAIL, "password": "Fresh-Start-2027"}).status_code == 200


def test_unknown_email_gets_the_same_answer_and_no_email(client, student):
    mailer.SENT.clear()
    known = _request_reset(client).json()
    unknown = _request_reset(client, "nobody@std.yildiz.edu.tr").json()
    assert known == unknown
    assert len(mailer.SENT) == 1


def test_only_the_newest_link_works(client, student):
    mailer.SENT.clear()
    _request_reset(client)
    _request_reset(client)
    old, new = (_link(m, "reset-password") for m in mailer.SENT)
    assert (
        client.post("/auth/password-reset/confirm", json={"token": old, "new_password": "Fresh-Start-2027"}).status_code
        == 400
    )
    assert (
        client.post("/auth/password-reset/confirm", json={"token": new, "new_password": "Fresh-Start-2027"}).status_code
        == 200
    )


def test_expired_link_is_refused(client, student, db_session):
    mailer.SENT.clear()
    _request_reset(client)
    token = _link(mailer.SENT[0], "reset-password")
    row = db_session.query(models.PasswordResetToken).one()
    row.expires_at = utcnow() - timedelta(seconds=1)
    db_session.commit()
    r = client.post("/auth/password-reset/confirm", json={"token": token, "new_password": "Fresh-Start-2027"})
    assert r.status_code == 400
    assert r.json()["error"] == recovery.INVALID_RESET


def test_at_most_three_reset_emails_per_hour_and_still_the_same_answer(client, student):
    mailer.SENT.clear()
    answers = {_request_reset(client).status_code for _ in range(5)}
    assert answers == {202}
    assert len(mailer.SENT) == 3


@pytest.mark.parametrize(
    "password, message",
    [
        ("short", "Use at least 8 characters."),
        ("password123", "This password is too common. Choose one that is harder to guess."),
        ("Secret123!", "Choose a password you have not used here."),
    ],
)
def test_new_password_rules(client, student, password, message):
    mailer.SENT.clear()
    _request_reset(client)
    token = _link(mailer.SENT[0], "reset-password")
    r = client.post("/auth/password-reset/confirm", json={"token": token, "new_password": password})
    assert r.status_code == 400 and r.json()["details"] == [{"field": "new_password", "message": message}]
    # the link still works after a refused password
    ok = client.post("/auth/password-reset/confirm", json={"token": token, "new_password": "Fresh-Start-2027"})
    assert ok.status_code == 200


def test_garbage_token_is_400_not_500(client):
    r = client.post("/auth/password-reset/confirm", json={"token": "x", "new_password": "Fresh-Start-2027"})
    assert r.status_code == 400


def test_mail_failure_does_not_change_the_reset_answer(client, student, monkeypatch):
    def broken(*args, **kwargs):
        raise mailer.MailError("down")

    monkeypatch.setattr(mailer, "send", broken)
    assert _request_reset(client).status_code == 202


def test_failed_reset_email_saves_nothing_and_the_earlier_link_keeps_working(client, student, db_session, monkeypatch):
    assert _request_reset(client).status_code == 202
    first = _link(mailer.SENT[-1], "reset-password")
    real_send = mailer.send

    def broken(*args, **kwargs):
        raise mailer.MailError("down")

    monkeypatch.setattr(mailer, "send", broken)
    assert _request_reset(client).status_code == 202
    assert db_session.query(models.PasswordResetToken).count() == 1  # the failed email left no row behind
    monkeypatch.setattr(mailer, "send", real_send)
    r = client.post("/auth/password-reset/confirm", json={"token": first, "new_password": "Fresh-Start-2027"})
    assert r.status_code == 200


def test_reset_email_is_sent_after_the_answer(student, db_session):
    """The request itself does no mail work, so existing and unknown emails answer equally fast."""
    mailer.SENT.clear()
    assert recovery.request_reset(db_session, "nobody@std.yildiz.edu.tr") is None
    deliver = recovery.request_reset(db_session, EMAIL)
    assert deliver is not None and mailer.SENT == []
    deliver()
    assert len(mailer.SENT) == 1
    assert db_session.query(models.PasswordResetToken).count() == 1


# ---------- email verification ----------


def test_registering_sends_a_verification_link_and_me_reports_it(api, client):
    mailer.SENT.clear()
    r = api.register(email="selin@std.yildiz.edu.tr")
    assert r.status_code == 201 and r.json()["email_verified"] is False
    assert mailer.SENT[-1]["Subject"] == "Confirm your UCPERT email address"
    headers = _auth(api, "selin@std.yildiz.edu.tr")
    assert client.get("/auth/me", headers=headers).json()["email_verified"] is False
    token = _link(mailer.SENT[-1], "verify-email")
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 200
    assert client.get("/auth/me", headers=headers).json()["email_verified"] is True
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 400  # used


def test_accounts_without_a_verification_row_count_as_verified(client, student, db_session):
    db_session.query(models.EmailVerification).delete()
    db_session.commit()
    assert client.get("/auth/me", headers=student).json()["email_verified"] is True


def test_resend_waits_a_minute_between_emails(api, client, db_session):
    api.register(email="selin@std.yildiz.edu.tr")
    headers = _auth(api, "selin@std.yildiz.edu.tr")
    r = client.post("/auth/verify-email/resend", headers=headers)
    assert r.status_code == 429 and int(r.headers["retry-after"]) > 0
    row = db_session.query(models.EmailVerification).one()
    row.sent_at = utcnow() - timedelta(seconds=61)
    db_session.commit()
    mailer.SENT.clear()
    assert client.post("/auth/verify-email/resend", headers=headers).status_code == 200
    assert len(mailer.SENT) == 1
    assert client.post("/auth/verify-email/resend").status_code == 401


def test_failed_verification_email_does_not_block_send_again(api, client, db_session, monkeypatch):
    api.register(email="selin@std.yildiz.edu.tr")
    headers = _auth(api, "selin@std.yildiz.edu.tr")
    first = _link(mailer.SENT[-1], "verify-email")
    row = db_session.query(models.EmailVerification).one()
    row.sent_at = utcnow() - timedelta(seconds=61)
    db_session.commit()
    real_send = mailer.send

    def broken(*args, **kwargs):
        raise mailer.MailError("down")

    monkeypatch.setattr(mailer, "send", broken)
    assert client.post("/auth/verify-email/resend", headers=headers).status_code == 503
    monkeypatch.setattr(mailer, "send", real_send)
    # Not "just sent, wait a minute": the failed email was not recorded …
    assert client.post("/auth/verify-email/resend", headers=headers).status_code == 200
    # … and a link from before a failure is replaced only by an email that really went out.
    assert client.post("/auth/verify-email", json={"token": first}).status_code == 400
    assert client.post("/auth/verify-email", json={"token": _link(mailer.SENT[-1], "verify-email")}).status_code == 200


def test_password_reset_also_confirms_the_email(api, client):
    api.register(email="selin@std.yildiz.edu.tr")
    mailer.SENT.clear()
    _request_reset(client, "selin@std.yildiz.edu.tr")
    token = _link(mailer.SENT[0], "reset-password")
    client.post("/auth/password-reset/confirm", json={"token": token, "new_password": "Fresh-Start-2027"})
    login = client.post("/auth/login", json={"email": "selin@std.yildiz.edu.tr", "password": "Fresh-Start-2027"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.get("/auth/me", headers=headers).json()["email_verified"] is True


def test_deleting_the_account_removes_its_tokens(client, student, db_session):
    _request_reset(client)
    assert client.request("DELETE", "/auth/me", headers=student, json={"password": "Secret123!"}).status_code == 204
    assert db_session.query(models.PasswordResetToken).count() == 0
    assert db_session.query(models.EmailVerification).count() == 0
