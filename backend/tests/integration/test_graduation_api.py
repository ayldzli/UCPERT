"""API tests – GET /curriculum/progress and the curriculum's "graduation" block (beyond the SRS)."""

import copy

import pytest

pytestmark = pytest.mark.integration

# The same block as docs/curriculum_template.json.
GRADUATION = {
    "required": [
        "CS101",
        "CS112",
        "CS201",
        {"code": "MATH121", "title": "Calculus I", "credits": 4},
        "MATH221",
        "ENG210",
        "CS315",
    ],
    "elective_credits": 9,
    "total_credits": 34,
}


@pytest.fixture
def student(api, sample_curriculum):
    """A student with the sample curriculum plus its graduation block."""
    doc = copy.deepcopy(sample_curriculum)
    doc["graduation"] = GRADUATION
    headers = api.headers_for(email="grad-student@std.yildiz.edu.tr")
    assert api.upload_json(headers, doc).status_code == 201
    return headers


def progress(client, headers, **params):
    return client.get("/curriculum/progress", headers=headers, params=params)


def test_progress_from_the_sample_curriculum(client, student):
    r = progress(client, student)
    assert r.status_code == 200, r.text
    body = r.json()
    by_code = {c["code"]: c for c in body["required"]["courses"]}
    # Sample: CS101 BB, MATH121 CC, CS112 DD are passed. MATH121 is not in the file: title/credits from the list.
    assert by_code["CS101"] == {
        "code": "CS101",
        "title": "Introduction to Programming",
        "credits": 4,
        "status": "done",
        "grade": "BB",
    }
    assert by_code["MATH121"] == {
        "code": "MATH121",
        "title": "Calculus I",
        "credits": 4,
        "status": "done",
        "grade": "CC",
    }
    assert by_code["CS112"]["status"] == "done"
    assert by_code["CS201"]["status"] == "remaining" and by_code["CS201"]["grade"] is None
    assert [c["code"] for c in body["required"]["courses"]] == [
        "CS101",
        "CS112",
        "CS201",
        "MATH121",
        "MATH221",
        "ENG210",
        "CS315",
    ]
    assert (body["required"]["done"], body["required"]["remaining"]) == (3, 4)
    assert body["credits"] == {"done": 11, "planned": 0, "total": 34, "percent": 32}
    assert body["electives"] == {"done": 0, "planned": 0, "needed": 9, "remaining": 9}
    assert body["complete"] is False and body["defined_in_file"] is True


def test_planned_courses_from_a_plan(api, client, student):
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    api.add(student, plan, api.section_id(student, "PSY101", "02"))  # an elective
    body = progress(client, student, plan_id=plan).json()
    by_code = {c["code"]: c for c in body["required"]["courses"]}
    assert by_code["CS201"]["status"] == "planned"
    assert body["required"]["planned"] == 1
    assert body["credits"]["planned"] == 7
    assert body["electives"]["planned"] == 3
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    assert progress(client, other, plan_id=plan).status_code in (403, 404)
    assert progress(client, student, plan_id=999999).status_code == 404


def test_failed_course_needs_a_retake_and_electives_count(api, client, sample_curriculum):
    doc = copy.deepcopy(sample_curriculum)
    doc["graduation"] = GRADUATION
    doc["completed_courses"] = [
        {"code": "CS201", "grade": "FF"},
        {"code": "PSY101", "grade": "AA"},
        {"code": "ART105", "grade": "BA"},
        {"code": "HIST120", "grade": "CC"},
    ]
    headers = api.headers_for(email="retake@std.yildiz.edu.tr")
    assert api.upload_json(headers, doc).status_code == 201
    body = progress(client, headers).json()
    by_code = {c["code"]: c for c in body["required"]["courses"]}
    assert by_code["CS201"]["status"] == "retake" and by_code["CS201"]["grade"] == "FF"
    assert body["electives"] == {"done": 9, "planned": 0, "needed": 9, "remaining": 0}


def test_without_a_graduation_block_required_means_non_elective(api, client, sample_curriculum):
    doc = copy.deepcopy(sample_curriculum)
    for c in doc["courses"]:
        c["is_elective"] = c["code"] in ("PSY101", "ART105")
    headers = api.headers_for(email="plain@std.yildiz.edu.tr")
    assert api.upload_json(headers, doc).status_code == 201
    body = progress(client, headers).json()
    codes = [c["code"] for c in body["required"]["courses"]]
    assert "PSY101" not in codes and "CS101" in codes and len(codes) == 10
    assert body["defined_in_file"] is False and body["electives"]["needed"] is None
    # Total = required credits when all are known.
    assert body["credits"]["total"] == sum(c["credits"] for c in body["required"]["courses"])


def test_complete_when_everything_is_passed(api, client, sample_curriculum):
    doc = copy.deepcopy(sample_curriculum)
    doc["graduation"] = {"required": ["CS101"], "elective_credits": 3, "total_credits": 7}
    doc["completed_courses"] = [{"code": "CS101", "grade": "AA"}, {"code": "PSY101", "grade": "BB"}]
    headers = api.headers_for(email="grad@std.yildiz.edu.tr")
    assert api.upload_json(headers, doc).status_code == 201
    body = progress(client, headers).json()
    assert body["complete"] is True and body["credits"]["percent"] == 100


@pytest.mark.parametrize(
    "graduation, field",
    [
        ("yes", "graduation"),
        ({"elective_credits": -1}, "graduation.elective_credits"),
        ({"total_credits": 401}, "graduation.total_credits"),
        ({"total_credits": True}, "graduation.total_credits"),
        ({"required": "CS101"}, "graduation.required"),
        ({"required": ["not a code"]}, "graduation.required[0]"),
        ({"required": ["CS101", "cs 101"]}, "graduation.required[1]"),
        ({"required": [{"code": "MATH121", "credits": 99}]}, "graduation.required[0].credits"),
        ({"required": [{"code": "MATH121", "title": ""}]}, "graduation.required[0].title"),
    ],
)
def test_bad_graduation_blocks_are_field_errors(api, sample_curriculum, graduation, field):
    doc = copy.deepcopy(sample_curriculum)
    doc["graduation"] = graduation
    headers = api.headers_for(email="bad@std.yildiz.edu.tr")
    r = api.upload_json(headers, doc)
    assert r.status_code == 400 and field in [d["field"] for d in r.json()["details"]]


def test_progress_needs_a_curriculum(api, client):
    headers = api.headers_for(email="empty@std.yildiz.edu.tr")
    assert progress(client, headers).status_code == 404


def test_deleting_the_account_removes_the_graduation_rows(api, client, student, db_session):
    from app import models

    assert db_session.query(models.CurriculumGraduation).count() == 1
    assert client.request("DELETE", "/auth/me", headers=student, json={"password": "Secret123!"}).status_code == 204
    db_session.expire_all()
    assert db_session.query(models.CurriculumGraduation).count() == 0
