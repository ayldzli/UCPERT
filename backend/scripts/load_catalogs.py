"""Load the shared department curricula into the database (beyond the SRS).

Run from backend/:  uv run python scripts/load_catalogs.py
(Docker: docker compose exec backend uv run --no-sync python scripts/load_catalogs.py)

Loads:
- the made-up sample curriculum (docs/curriculum_template.json) as "UCPERT Sample University",
- every docs/catalogs/*.json file: a normal curriculum file plus a "catalog" object with university, department,
  term and source.
A curriculum that already exists (same university, department and term) is replaced, so students who selected it
are offered the update. Instructor names and completed courses are never stored in shared curricula.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import models  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.services import catalog_service  # noqa: E402
from app.services.catalog_service import CatalogService  # noqa: E402
from app.services.curriculum_parser import parse_and_validate  # noqa: E402

DOCS = Path(__file__).resolve().parents[2] / "docs"
SAMPLE_META = {
    "university": "UCPERT Sample University",
    "department": "Computer Engineering",
    "term": "2026-2027 Spring",
    "source": "Made-up sample curriculum for testing (docs/curriculum_template.json).",
}


def entries():
    yield SAMPLE_META, DOCS / "curriculum_template.json"
    for path in sorted((DOCS / "catalogs").glob("*.json")):
        meta = json.loads(path.read_text(encoding="utf-8")).get("catalog")
        if not isinstance(meta, dict):
            print(f'Skipped {path.name}: no "catalog" object with university, department and term')
            continue
        yield meta, path


def main() -> int:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        svc = CatalogService(db)
        for raw_meta, path in entries():
            meta = catalog_service.clean_meta(
                raw_meta.get("university", ""),
                raw_meta.get("department", ""),
                raw_meta.get("term", ""),
                raw_meta.get("source"),
            )
            _, parsed = parse_and_validate(path.name, "application/json", path.read_bytes())
            existing = (
                db.query(models.CatalogCurriculum)
                .filter_by(university=meta["university"], department=meta["department"], term=meta["term"])
                .first()
            )
            if existing:
                c, _ = svc.replace(None, existing.id, parsed, meta["source"])
                print(f"Replaced {c.university} – {c.department} ({c.term}): {c.course_count} courses")
            else:
                c, _ = svc.create(None, meta, parsed)
                print(f"Added    {c.university} – {c.department} ({c.term}): {c.course_count} courses")
    return 0


if __name__ == "__main__":
    sys.exit(main())
