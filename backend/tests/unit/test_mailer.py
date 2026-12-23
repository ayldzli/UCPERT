"""Unit tests – mailer (beyond the SRS): the SMTP and outbox backends, with a fake SMTP server (no network)."""

import smtplib

import pytest

from app import config
from app.services import mailer

pytestmark = pytest.mark.unit


class FakeSMTP:
    """Stands in for smtplib.SMTP and records what the mailer did."""

    instances: list["FakeSMTP"] = []
    fail_on: str | None = None

    def __init__(self, host, port, timeout=None):
        self.host, self.port, self.timeout = host, port, timeout
        self.calls: list[str] = []
        self.sent = []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.calls.append("quit")
        return False

    def _maybe_fail(self, step):
        self.calls.append(step)
        if FakeSMTP.fail_on == step:
            raise smtplib.SMTPAuthenticationError(535, b"bad credentials")

    def starttls(self):
        self._maybe_fail("starttls")

    def login(self, user, password):
        self.login_args = (user, password)
        self._maybe_fail("login")

    def send_message(self, msg):
        self._maybe_fail("send")
        self.sent.append(msg)


@pytest.fixture
def smtp(monkeypatch):
    FakeSMTP.instances = []
    FakeSMTP.fail_on = None
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(config, "MAIL_BACKEND", "smtp")
    monkeypatch.setattr(config, "SMTP_HOST", "smtp.example.test")
    monkeypatch.setattr(config, "SMTP_PORT", 587)
    monkeypatch.setattr(config, "SMTP_USERNAME", "sender@example.test")
    monkeypatch.setattr(config, "SMTP_PASSWORD", "app-key")
    monkeypatch.setattr(config, "SMTP_STARTTLS", True)
    return FakeSMTP


def test_smtp_sends_with_starttls_and_login(smtp):
    # Arrange – the fixture configures the SMTP backend with a fake server
    # Act
    mailer.send("ece@example.edu", "Reset your UCPERT password", "Your link: https://ucpert.test/reset?token=abc")
    # Assert
    server = smtp.instances[0]
    assert (server.host, server.port, server.timeout) == ("smtp.example.test", 587, 10)
    assert server.calls == ["starttls", "login", "send", "quit"]  # encryption before the password is sent
    assert server.login_args == ("sender@example.test", "app-key")
    msg = server.sent[0]
    assert msg["To"] == "ece@example.edu" and msg["Subject"] == "Reset your UCPERT password"
    assert msg["From"] == config.MAIL_FROM


def test_smtp_without_starttls_or_username(smtp, monkeypatch):
    monkeypatch.setattr(config, "SMTP_STARTTLS", False)
    monkeypatch.setattr(config, "SMTP_USERNAME", "")
    mailer.send("ece@example.edu", "Subject", "Body")
    assert smtp.instances[0].calls == ["send", "quit"]


@pytest.mark.parametrize("step", ["starttls", "login", "send"])
def test_smtp_failure_becomes_mail_error_and_hides_the_link(smtp, step, caplog):
    smtp.fail_on = step
    with pytest.raises(mailer.MailError):
        mailer.send("ece@example.edu", "Reset", "secret link https://ucpert.test/reset?token=abc")
    assert "token=abc" not in caplog.text  # the one-time link is never logged


def test_unreachable_smtp_server_becomes_mail_error(monkeypatch):
    def refuse(*args, **kwargs):
        raise ConnectionRefusedError("no server")

    monkeypatch.setattr(mailer.smtplib, "SMTP", refuse)
    monkeypatch.setattr(config, "MAIL_BACKEND", "smtp")
    with pytest.raises(mailer.MailError):
        mailer.send("ece@example.edu", "Subject", "Body")


def test_outbox_writes_an_eml_file(monkeypatch, tmp_path):
    monkeypatch.setattr(config, "MAIL_BACKEND", "outbox")
    monkeypatch.setattr(config, "MAIL_OUTBOX_DIR", str(tmp_path / "outbox"))
    mailer.send("ece@example.edu", "Confirm your email", "Body text")
    files = list((tmp_path / "outbox").glob("*.eml"))
    assert len(files) == 1
    content = files[0].read_bytes().decode()
    assert "To: ece@example.edu" in content and "Subject: Confirm your email" in content
