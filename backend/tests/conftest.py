"""Shared pytest fixtures.

Integration tests use a fresh in-memory SQLite database per test by default (fast, isolated).
Set TEST_DATABASE_URL=postgresql://... to run the same tests against a PostgreSQL test database.
"""

import io
import json
import os
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("PASSWORD_HASH_ITERATIONS", "1000")  # keep hashing fast in tests
os.environ["ADVISOR_REGISTRATION_CODE"] = "test-advisor-code"  # fake code, only used by tests

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db, make_engine
from app.main import create_app

FIXTURES = Path(__file__).parent / "fixtures"
TEST_DB_URL = os.getenv("TEST_DATABASE_URL", "sqlite://")


@pytest.fixture(autouse=True)
def _reset_login_limiter():
    """Each test starts with no recorded failed logins."""
    from app.services.rate_limiter import login_limiter

    login_limiter.clear()
    yield
    login_limiter.clear()


@pytest.fixture(autouse=True)
def _mail_in_memory(monkeypatch):
    """Emails go to a list (never files or SMTP); the reset limiter starts empty."""
    from app import config
    from app.services import mailer
    from app.services.account_recovery_service import reset_limiter

    monkeypatch.setattr(config, "MAIL_BACKEND", "memory")
    mailer.SENT.clear()
    reset_limiter.clear()
    yield mailer.SENT
    mailer.SENT.clear()


@pytest.fixture
def sample_curriculum() -> dict:
    return json.loads((FIXTURES / "sample_curriculum.json").read_text())


@pytest.fixture
def engine():
    if TEST_DB_URL.startswith("sqlite"):
        eng = make_engine(TEST_DB_URL, poolclass=StaticPool)
    else:
        eng = make_engine(TEST_DB_URL)
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    yield eng
    Base.metadata.drop_all(eng)
    eng.dispose()


@pytest.fixture
def db_session(engine):
    Session = sessionmaker(bind=engine, autoflush=False)
    s = Session()
    yield s
    s.close()


@pytest.fixture
def client(engine):
    Session = sessionmaker(bind=engine, autoflush=False)

    def override_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app = create_app(create_tables=False)
    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as c:
        yield c


class Api:
    """Small helper so tests read like user actions."""

    def __init__(self, client):
        self.c = client

    def register(
        self, email="ece@std.yildiz.edu.tr", password="Secret123!", role="student", full_name="Ece Yilmaz", **extra
    ):
        if role == "advisor":
            extra.setdefault("advisor_code", "test-advisor-code")
        return self.c.post(
            "/auth/register", json={"email": email, "password": password, "full_name": full_name, "role": role, **extra}
        )

    def login(self, email="ece@std.yildiz.edu.tr", password="Secret123!"):
        return self.c.post("/auth/login", json={"email": email, "password": password})

    def headers_for(self, email="ece@std.yildiz.edu.tr", role="student", **extra):
        self.register(email=email, role=role, **extra)
        token = self.login(email=email).json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def upload_json(self, headers, doc, filename="curriculum.json"):
        data = json.dumps(doc).encode() if isinstance(doc, dict) else doc
        return self.c.post(
            "/curriculum/upload", headers=headers, files={"file": (filename, io.BytesIO(data), "application/json")}
        )

    def section_id(self, headers, code, section="01"):
        course = next(c for c in self.c.get(f"/courses?q={code}", headers=headers).json()["items"] if c["code"] == code)
        return next(s["id"] for s in course["sections"] if s["section"] == section)

    def new_plan(self, headers, semester="Fall 2026"):
        return self.c.post("/plans", headers=headers, json={"semester": semester}).json()["id"]

    def add(self, headers, plan_id, section_id, force=False):
        return self.c.post(
            f"/plans/{plan_id}/sections", headers=headers, json={"section_id": section_id, "force": force}
        )


@pytest.fixture
def api(client):
    return Api(client)


@pytest.fixture
def admin(api, db_session):
    """A logged-in admin. Admins cannot register through the API, so it is created like scripts/create_admin.py."""
    from app.services.auth_service import AuthService, SessionRepository, UserRepository

    AuthService(UserRepository(db_session), SessionRepository(db_session)).register(
        "admin@yildiz.edu.tr", "Secret123!", "UCPERT Admin", role="admin", trusted=True
    )
    token = api.login(email="admin@yildiz.edu.tr").json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def student(api, sample_curriculum):
    """A logged-in student with the sample curriculum uploaded."""
    headers = api.headers_for(student_number="21011001", department="Computer Engineering")
    assert api.upload_json(headers, sample_curriculum).status_code == 201
    return headers
