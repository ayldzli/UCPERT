"""Unit tests – AuthService + password hashing (FR-01..FR-03, NFR-SEC-03).

The user and session repositories are replaced with unittest.mock objects,
so these tests never touch a database.
"""

from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from sqlalchemy.exc import OperationalError

from app import models
from app.models import utcnow
from app.services import security
from app.services.auth_service import AuthService
from app.services.errors import Conflict, Forbidden, ServiceUnavailable, Unauthorized, ValidationFailed

pytestmark = pytest.mark.unit


@pytest.fixture
def users():
    repo = MagicMock()
    repo.get_by_email.return_value = None
    repo.add.side_effect = lambda u: u
    return repo


@pytest.fixture
def sessions():
    return MagicMock()


@pytest.fixture
def service(users, sessions):
    return AuthService(users, sessions, ttl_hours=1)


# ---------- password hashing ----------


def test_password_is_hashed_not_stored_in_plain_text():
    hashed = security.hash_password("Secret123!", iterations=1000)
    assert "Secret123!" not in hashed
    assert hashed.startswith("pbkdf2_sha256$1000$")
    assert security.verify_password("Secret123!", hashed)
    assert not security.verify_password("secret123!", hashed)


def test_same_password_gets_different_salt():
    assert security.hash_password("Secret123!", 1000) != security.hash_password("Secret123!", 1000)


@pytest.mark.parametrize("stored", ["", "plain-text", "md5$1$aa$bb", "pbkdf2_sha256$x$zz$yy", None])
def test_verify_rejects_malformed_hashes(stored):
    assert security.verify_password("anything", stored) is False


def test_hash_rejects_empty_password():
    with pytest.raises(ValueError):
        security.hash_password("")


# ---------- register ----------


def test_register_success_normalises_email_and_hashes_password(service, users):
    # Act
    user = service.register(" Ece@Std.Yildiz.edu.tr ", "Secret123!", "Ece Yilmaz")
    # Assert
    users.get_by_email.assert_called_once_with("ece@std.yildiz.edu.tr")
    users.add.assert_called_once()
    assert user.email == "ece@std.yildiz.edu.tr"
    assert user.password_hash != "Secret123!"
    assert security.verify_password("Secret123!", user.password_hash)


def test_register_fails_if_email_already_exists(service, users):
    # Arrange – mock the repository to return an existing user
    users.get_by_email.return_value = SimpleNamespace(id=1, email="ece@std.yildiz.edu.tr")
    # Act / Assert
    with pytest.raises(Conflict, match="already exists"):
        service.register("ece@std.yildiz.edu.tr", "Secret123!", "Ece")
    users.add.assert_not_called()


def test_register_validation_lists_every_bad_field(service, users):
    with pytest.raises(ValidationFailed) as e:
        service.register("not-an-email", "short", "  ", role="admin")
    assert {d["field"] for d in e.value.details} == {"email", "password", "full_name", "role"}
    users.get_by_email.assert_not_called()


def test_register_database_error_becomes_service_unavailable(service, users):
    users.add.side_effect = OperationalError("INSERT", {}, Exception("connection lost"))
    with pytest.raises(ServiceUnavailable):
        service.register("ece@std.yildiz.edu.tr", "Secret123!", "Ece")


# ---------- login / session ----------


def stored_user(password="Secret123!"):
    return SimpleNamespace(id=7, email="ece@std.yildiz.edu.tr", password_hash=security.hash_password(password, 1000))


def test_login_with_valid_credentials_creates_session(service, users, sessions):
    users.get_by_email.return_value = stored_user()
    token = service.login("ece@std.yildiz.edu.tr", "Secret123!")
    assert isinstance(token, str) and len(token) >= 32
    user_id, saved_token, expires = sessions.create.call_args.args
    assert user_id == 7 and saved_token == token
    assert timedelta(minutes=59) < expires - utcnow() <= timedelta(hours=1)


@pytest.mark.parametrize(
    "email, password", [("ece@std.yildiz.edu.tr", "wrong-pass"), ("nobody@std.yildiz.edu.tr", "Secret123!")]
)
def test_login_rejects_wrong_password_and_unknown_email_with_same_message(service, users, sessions, email, password):
    users.get_by_email.side_effect = lambda e: stored_user() if e == "ece@std.yildiz.edu.tr" else None
    with pytest.raises(Unauthorized, match="Incorrect email or password"):
        service.login(email, password)
    sessions.create.assert_not_called()


def test_login_database_error(service, users):
    users.get_by_email.side_effect = OperationalError("SELECT", {}, Exception("db down"))
    with pytest.raises(ServiceUnavailable):
        service.login("ece@std.yildiz.edu.tr", "Secret123!")


@pytest.mark.parametrize(
    "session",
    [
        None,
        SimpleNamespace(revoked=True, expires_at=utcnow() + timedelta(hours=1), user="u"),
        SimpleNamespace(revoked=False, expires_at=utcnow() - timedelta(seconds=1), user="u"),
    ],
    ids=["unknown", "revoked", "expired"],
)
def test_resolve_rejects_invalid_sessions(service, sessions, session):
    sessions.get.return_value = session
    with pytest.raises(Unauthorized):
        service.resolve("some-token")


def test_resolve_returns_user_for_valid_session(service, sessions):
    sessions.get.return_value = SimpleNamespace(
        revoked=False, user="the-user", expires_at=utcnow() + timedelta(minutes=5)
    )
    assert service.resolve("tok") == "the-user"


def test_logout_revokes_session(service, sessions):
    service.logout("tok")
    sessions.revoke.assert_called_once_with("tok")


# ---------- advisor accounts (BUG-20) and login timing (BUG-21) ----------


def test_advisor_registration_is_closed_when_no_code_is_configured(users, sessions):
    service = AuthService(users, sessions, advisor_code="")
    with pytest.raises(Forbidden):
        service.register("hoca@yildiz.edu.tr", "Secret123!", "Dr. Aydin", role="advisor", advisor_code="")
    users.add.assert_not_called()


@pytest.mark.parametrize("given, allowed", [("dept-code", True), ("DEPT-CODE", False), (None, False), ("x", False)])
def test_advisor_registration_checks_the_code(users, sessions, given, allowed):
    service = AuthService(users, sessions, advisor_code="dept-code")
    if allowed:
        assert service.register("h@y.edu", "Secret123!", "Dr. A", role="advisor", advisor_code=given).role == "advisor"
    else:
        with pytest.raises(Forbidden):
            service.register("h@y.edu", "Secret123!", "Dr. A", role="advisor", advisor_code=given)


def test_student_registration_ignores_the_advisor_code(service, users):
    assert service.register("ece@std.yildiz.edu.tr", "Secret123!", "Ece").role == "student"


def test_unknown_email_is_checked_against_a_dummy_hash(service, users, monkeypatch):
    checked = []
    monkeypatch.setattr(security, "verify_password", lambda p, stored: checked.append(stored) or True)
    with pytest.raises(Unauthorized):
        service.login("nobody@std.yildiz.edu.tr", "Secret123!")  # even a "matching" dummy never logs in
    assert len(checked) == 1 and checked[0].startswith("pbkdf2_sha256$")


def test_session_tokens_are_stored_as_digests():
    from app.services.auth_service import SessionRepository, token_digest

    db = MagicMock()
    repo = SessionRepository(db)
    saved = repo.create(7, "raw-token", utcnow())
    assert saved.token == token_digest("raw-token") != "raw-token" and len(saved.token) == 64
    repo.get("raw-token")
    db.get.assert_called_with(models.SessionToken, token_digest("raw-token"))


# ---------- account deletion (beyond the SRS) ----------


def test_delete_account_checks_the_password_first(service, users):
    with pytest.raises(Forbidden):
        service.delete_account(stored_user(), "wrong-pass")
    users.delete_with_data.assert_not_called()


def test_delete_account_with_right_password_deletes_user_and_data(service, users):
    user = stored_user()
    service.delete_account(user, "Secret123!")
    users.delete_with_data.assert_called_once_with(user)


def test_delete_account_database_error_becomes_service_unavailable(service, users):
    users.delete_with_data.side_effect = OperationalError("DELETE", {}, Exception("db down"))
    with pytest.raises(ServiceUnavailable, match="Nothing was changed"):
        service.delete_account(stored_user(), "Secret123!")


# ---------- change password (beyond the SRS) ----------


def test_change_password_checks_current_password_first(service, sessions):
    with pytest.raises(Forbidden):
        service.change_password(stored_user(), "wrong-pass", "New-Secret-456", "tok")
    sessions.revoke_all_except.assert_not_called()


@pytest.mark.parametrize("new", ["short", "Secret123!"], ids=["too-short", "unchanged"])
def test_change_password_rejects_weak_or_unchanged_passwords(service, sessions, new):
    with pytest.raises(ValidationFailed):
        service.change_password(stored_user(), "Secret123!", new, "tok")
    sessions.revoke_all_except.assert_not_called()


def test_change_password_rehashes_and_ends_other_sessions(service, sessions):
    user = stored_user()
    old_hash = user.password_hash
    sessions.revoke_all_except.return_value = 2
    assert service.change_password(user, "Secret123!", "New-Secret-456", "tok") == 2
    assert user.password_hash != old_hash and security.verify_password("New-Secret-456", user.password_hash)
    sessions.revoke_all_except.assert_called_once_with(user.id, "tok")


@pytest.mark.parametrize(
    "password, problem",
    [("short", "short"), ("password", "common"), ("PassWord1", "common"), ("Secret123!", None), ("long enough", None)],
)
def test_password_problem(password, problem):
    from app.services.auth_service import password_problem

    assert password_problem(password) == problem
