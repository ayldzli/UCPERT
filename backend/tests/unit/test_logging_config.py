"""Unit tests – logging setup, redaction and pseudonyms (beyond the SRS)."""

import logging

import pytest

from app.logging_config import account_ref, redact, request_id_var, setup_logging

pytestmark = pytest.mark.unit


@pytest.mark.parametrize(
    "text, leaked",
    [
        ("Authorization: Bearer Ag2eUqnt80imPje3ifaEM_LCAYggy8ub", "Ag2eUqnt80imPje3ifaEM_LCAYggy8ub"),
        ('{"email": "a@b.co", "password": "Secret123!"}', "Secret123!"),
        ("password=hunter2hunter2 next", "hunter2hunter2"),
        ('{"share_token": "abcDEF123456789xyz"}', "abcDEF123456789xyz"),
        ("advisor_code: dept-code-2026", "dept-code-2026"),
    ],
)
def test_redact_masks_secrets(text, leaked):
    cleaned = redact(text)
    assert leaked not in cleaned and "***" in cleaned


def test_redact_leaves_normal_text_alone():
    text = "Upload accepted user=3 upload=7 format=JSON bytes=2048 courses=12"
    assert redact(text) == text


def test_account_ref_is_stable_case_insensitive_and_hides_the_email():
    ref = account_ref("Ece@Std.Yildiz.edu.tr ")
    assert ref == account_ref("ece@std.yildiz.edu.tr") and ref.startswith("acct-") and "ece" not in ref
    assert account_ref("other@std.yildiz.edu.tr") != ref


def test_log_file_gets_request_id_and_redacted_text(tmp_path):
    log_file = tmp_path / "logs" / "ucpert.log"
    logger = setup_logging("INFO", str(log_file))
    token = request_id_var.set("req-123")
    try:
        logging.getLogger("ucpert.test").info("hello %s", "Bearer abcdefghijklmnop")
        logging.getLogger("ucpert.test").debug("not written at INFO level")
    finally:
        request_id_var.reset(token)
        for h in logger.handlers:
            h.flush()
    text = log_file.read_text()
    assert "[req-123] hello Bearer ***" in text and "abcdefghijklmnop" not in text
    assert "not written" not in text
    setup_logging("INFO", None)  # back to console only for the other tests


def test_setup_logging_twice_does_not_duplicate_handlers():
    setup_logging("INFO", None)
    logger = setup_logging("WARNING", None)
    ours = [h for h in logger.handlers if getattr(h, "_ucpert_handler", False)]  # pytest adds its own handlers
    assert len(ours) == 1 and logger.level == logging.WARNING
    setup_logging("INFO", None)
