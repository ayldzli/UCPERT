"""Unit tests – RateLimiter (SDD Fig. 1 gateway rate limiting). A fake clock replaces real time."""

import pytest

from app.services.rate_limiter import RateLimiter, forget_login_failures, login_key, login_limiter

pytestmark = pytest.mark.unit


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return FakeClock()


@pytest.fixture
def limiter(clock):
    return RateLimiter(max_attempts=5, window_seconds=60, clock=clock)


def test_allows_up_to_the_limit_then_blocks(limiter):
    # Arrange / Act – four failures: still allowed
    for _ in range(4):
        limiter.hit("k")
    assert not limiter.is_blocked("k")
    # Act – fifth failure
    limiter.hit("k")
    # Assert
    assert limiter.is_blocked("k")


def test_unblocks_when_the_oldest_attempt_leaves_the_window(limiter, clock):
    for i in range(5):
        clock.now = 1000 + i * 10  # attempts at t=1000,1010,...,1040
        limiter.hit("k")
    clock.now = 1059.9
    assert limiter.is_blocked("k")
    clock.now = 1060.0  # first attempt is now exactly 60 s old
    assert not limiter.is_blocked("k")


def test_retry_after_counts_down_to_the_oldest_attempt(limiter, clock):
    for _ in range(5):
        limiter.hit("k")  # all at t=1000
    clock.now = 1015
    assert limiter.retry_after("k") == 45
    clock.now = 1059.5
    assert limiter.retry_after("k") == 1  # never 0 while still blocked
    clock.now = 1060
    assert limiter.retry_after("k") == 0


def test_keys_are_independent(limiter):
    for _ in range(5):
        limiter.hit("a")
    assert limiter.is_blocked("a")
    assert not limiter.is_blocked("b")


def test_reset_and_clear(limiter):
    for _ in range(5):
        limiter.hit("a")
        limiter.hit("b")
    limiter.reset("a")
    assert not limiter.is_blocked("a") and limiter.is_blocked("b")
    limiter.clear()
    assert not limiter.is_blocked("b")


def test_old_keys_are_forgotten(limiter, clock):
    limiter.hit("k")
    clock.now += 61
    limiter.is_blocked("k")
    assert "k" not in limiter._hits  # memory does not grow forever


def test_login_key_normalises_email_and_handles_missing_ip():
    assert login_key("10.0.0.1", "  Ece@STD.yildiz.edu.tr ") == "10.0.0.1|ece@std.yildiz.edu.tr"
    assert login_key(None, "a@b.co") == "unknown|a@b.co"


def test_reset_where_forgets_only_matching_keys(limiter):
    for _ in range(5):
        limiter.hit("a|x")
        limiter.hit("b|y")
    limiter.reset_where(lambda key: key.endswith("|x"))
    assert not limiter.is_blocked("a|x")
    assert limiter.is_blocked("b|y")


def test_forget_login_failures_clears_that_email_from_every_ip():
    for ip in ("10.0.0.1", "10.0.0.2"):
        for _ in range(login_limiter.max_attempts):
            login_limiter.hit(login_key(ip, "Ece@Example.edu"))
    for _ in range(login_limiter.max_attempts):
        login_limiter.hit(login_key("10.0.0.1", "other@example.edu"))
    forget_login_failures(" ECE@example.edu ")
    assert not login_limiter.is_blocked(login_key("10.0.0.1", "ece@example.edu"))
    assert not login_limiter.is_blocked(login_key("10.0.0.2", "ece@example.edu"))
    assert login_limiter.is_blocked(login_key("10.0.0.1", "other@example.edu"))  # other accounts untouched
