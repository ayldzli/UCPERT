"""Create an academic advisor account directly in the database (BUG-20).

Advisors cannot self-register unless ADVISOR_REGISTRATION_CODE is set, so the department (or you, for a demo)
creates them with this script. The password is asked for at a hidden prompt, so it never lands in your shell history.

    uv run python scripts/create_advisor.py hoca@yildiz.edu.tr "Dr. Ayse Aydin"

Uses DATABASE_URL (shell or backend/.env), like the API itself.
"""

import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import models  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.services.auth_service import AuthService, SessionRepository, UserRepository  # noqa: E402
from app.services.errors import ServiceError  # noqa: E402


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    email, full_name = sys.argv[1], sys.argv[2]
    password = getpass.getpass("Password for the advisor (min. 8 characters): ")
    if password != getpass.getpass("Repeat the password: "):
        print("The passwords do not match.")
        return 1
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # A one-off code lets the normal register() path (with all its checks) create the advisor.
        one_off = "create-advisor-script"
        service = AuthService(UserRepository(db), SessionRepository(db), advisor_code=one_off)
        user = service.register(email, password, full_name, role="advisor", advisor_code=one_off)
    except ServiceError as e:
        print(f"Error: {e.message}")
        for d in e.details or []:
            print(f"  - {d['field']}: {d['message']}")
        return 1
    finally:
        db.close()
    print(f"Advisor created: {user.email} (id {user.id})")
    return 0


if __name__ == "__main__":
    assert models  # tables are registered by importing app.models
    sys.exit(main())
