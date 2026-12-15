"""The department curricula shipped in docs/catalogs/ must load: valid curriculum, catalog details, no personal data."""

import json
from pathlib import Path

import pytest

from app.services.catalog_service import clean_meta, strip_personal_data
from app.services.curriculum_parser import parse_and_validate

FILES = sorted((Path(__file__).resolve().parents[3] / "docs" / "catalogs").glob("*.json"))


def test_there_is_at_least_one_real_department_curriculum():
    assert FILES


@pytest.mark.parametrize("path", FILES, ids=[p.name for p in FILES])
def test_catalog_file_is_a_valid_curriculum_with_details_and_no_personal_data(path):
    raw = path.read_bytes()
    _, parsed = parse_and_validate(path.name, "application/json", raw)
    meta = clean_meta(**json.loads(raw)["catalog"])  # raises with field messages if a detail is missing
    assert meta["source"], "say where the course facts come from and when"
    assert parsed["completed_courses"] == []
    assert all(s.get("instructor") is None for c in parsed["courses"] for s in c["sections"])
    assert strip_personal_data(parsed)[1] == {"instructors": 0, "completed_courses": 0}


def test_ytu_spring_catalog_keeps_the_published_prerequisites():
    path = next(p for p in FILES if p.name.startswith("ytu-bilgisayar"))
    _, parsed = parse_and_validate(path.name, "application/json", path.read_bytes())
    by_code = {c["code"]: c for c in parsed["courses"]}
    assert [p["code"] for p in by_code["BLM2512"]["prerequisites"]] == ["BLM1011"]
    assert [p["code"] for p in by_code["BLM9000"]["prerequisites"]] == ["BLM3010"]
    assert by_code["BLM9000"]["sections"][0]["meetings"] == []  # graduation project: no weekly class time
