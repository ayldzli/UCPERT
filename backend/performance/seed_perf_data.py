"""Seed a performance-test database with N students, each with the sample curriculum
and a 6-course draft plan (one known conflict, so the conflict engine does real work).

Usage (from backend/):
    DATABASE_URL=postgresql+psycopg://postgres@localhost/ucpert_perf uv run python performance/seed_perf_data.py 60
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import models  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.services import catalogue_service as cat  # noqa: E402
from app.services import curriculum_parser as parser  # noqa: E402
from app.services import plan_service as ps  # noqa: E402
from app.services.auth_service import AuthService, SessionRepository, UserRepository  # noqa: E402

PASSWORD = "LoadTest123!"
PLAN = [("CS201", "01"), ("MATH221", "01"), ("PSY101", "01"), ("ECON101", "01"), ("ENG210", "01"), ("CS318", "01")]


def main(n: int):
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    raw = (Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "sample_curriculum.json").read_bytes()
    _, data = parser.parse_and_validate("sample.json", "application/json", raw)
    db = SessionLocal()
    auth = AuthService(UserRepository(db), SessionRepository(db))
    for i in range(n):
        user = auth.register(f"student{i:03d}@std.yildiz.edu.tr", PASSWORD, f"Load Student {i}")
        cat.store_curriculum(db, user, "sample.json", "JSON", data)
        plan = ps.create_plan(db, user, "Fall 2026")
        for code, sec in PLAN:
            section = (
                db.query(models.CourseSection)
                .join(models.Course)
                .filter(
                    models.Course.code == code,
                    models.CourseSection.section_code == sec,
                    models.Course.upload_id == cat.active_upload(db, user.id).id,
                )
                .one()
            )
            ps.add_section(db, user, plan.id, section.id, force=True)
    db.close()
    print(f"Seeded {n} students, each with a {len(PLAN)}-course plan.")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
