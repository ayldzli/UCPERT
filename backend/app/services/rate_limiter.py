"""In-memory sliding-window rate limiter (SDD Fig. 1 gateway: "rate limiting").

Used for failed logins: after `max_attempts` failures for the same key inside `window_seconds`,
further attempts are refused until the oldest failure leaves the window.

Limits are per worker process. With several servers or workers a shared store (e.g. Redis)
would be needed; that is acceptable for this release and documented in backend/README.md.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable

from app.config import LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW


class RateLimiter:
    def __init__(self, max_attempts: int, window_seconds: float, clock: Callable[[], float] = time.monotonic):
        self.max_attempts = max_attempts
        self.window = window_seconds
        self.clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> deque[float]:
        hits = self._hits.get(key)
        if hits is None:
            return deque()
        while hits and now - hits[0] >= self.window:
            hits.popleft()
        if not hits:
            del self._hits[key]  # keep memory bounded: forget keys with no recent hits
        return hits

    def is_blocked(self, key: str) -> bool:
        with self._lock:
            return len(self._recent(key, self.clock())) >= self.max_attempts

    def hit(self, key: str) -> None:
        """Record one attempt (e.g. one failed login)."""
        with self._lock:
            now = self.clock()
            self._recent(key, now)
            self._hits.setdefault(key, deque()).append(now)

    def retry_after(self, key: str) -> int:
        """Whole seconds until the next attempt would be allowed (0 if allowed now)."""
        with self._lock:
            now = self.clock()
            hits = self._recent(key, now)
            if len(hits) < self.max_attempts:
                return 0
            return max(1, math.ceil(self.window - (now - hits[0])))

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def reset_where(self, matches: Callable[[str], bool]) -> None:
        """Forget every key for which `matches(key)` is true."""
        with self._lock:
            for key in [k for k in self._hits if matches(k)]:
                del self._hits[key]

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter(LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW)


def login_key(client_ip: str | None, email: str) -> str:
    # Per IP *and* email: stops password guessing on one account without locking out a whole
    # campus or lab that shares a single public IP address.
    return f"{client_ip or 'unknown'}|{(email or '').strip().lower()}"


def forget_login_failures(email: str) -> None:
    """After a password reset: the owner proved they control the email, so earlier failed logins (from any IP) no
    longer block them."""
    suffix = "|" + (email or "").strip().lower()
    login_limiter.reset_where(lambda key: key.endswith(suffix))
