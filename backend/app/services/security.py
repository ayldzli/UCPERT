"""Password hashing (NFR-SEC-03) and session token helpers.

Uses PBKDF2-HMAC-SHA256 from the standard library, so no extra native dependency is needed.
Stored format: pbkdf2_sha256$<iterations>$<salt_hex>$<hash_hex>
"""

import hashlib
import hmac
import secrets
import threading

from app.config import PASSWORD_HASH_CONCURRENCY, PASSWORD_HASH_ITERATIONS

ALGORITHM = "pbkdf2_sha256"

# BUG-10: at most PASSWORD_HASH_CONCURRENCY hashes run at once (a burst of logins queues here for a moment), so the
# remaining cores stay free for everything else – above all the conflict checks of students already logged in.
_hash_slots = threading.BoundedSemaphore(PASSWORD_HASH_CONCURRENCY)


def _pbkdf2(password: str, salt: bytes, iterations: int) -> bytes:
    with _hash_slots:
        return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)


def hash_password(password: str, iterations: int = PASSWORD_HASH_ITERATIONS) -> str:
    if not isinstance(password, str) or password == "":
        raise ValueError("Password must be a non-empty string")
    salt = secrets.token_bytes(16)
    digest = _pbkdf2(password, salt, iterations)
    return f"{ALGORITHM}${iterations}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt_hex, hash_hex = stored.split("$")
        if algorithm != ALGORITHM:
            return False
        digest = _pbkdf2(password, bytes.fromhex(salt_hex), int(iterations))
    except (ValueError, AttributeError, TypeError):
        return False
    return hmac.compare_digest(digest.hex(), hash_hex)


def new_token() -> str:
    return secrets.token_urlsafe(32)
