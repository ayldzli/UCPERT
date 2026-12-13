"""Regression tests for defects found during D4 testing (see Defect Report, section 5.3)."""
import pytest

pytestmark = pytest.mark.integration


def test_bug03_prerequisites_as_plain_string_is_rejected(api):
    # Before the fix "CS101" was split into prerequisites C, S, 1, 0, 1
    headers = api.headers_for()
    r = api.upload_json(headers, {"courses": [{"code": "CS201", "title": "DS", "prerequisites": "CS101"}]})
    assert r.status_code == 400
    assert r.json()["details"] == [{"field": "courses[0].prerequisites", "message": "Prerequisites must be a list."}]


def test_bug04_meeting_that_is_not_an_object_returns_400_not_500(api):
    headers = api.headers_for()
    r = api.upload_json(headers, {"courses": [{"code": "CS201", "title": "DS",
                                               "sections": [{"section": "01", "meetings": ["MON 9-10"]}]}]})
    assert r.status_code == 400
    assert r.json()["details"][0]["field"] == "courses[0].sections[0].meetings[0]"


@pytest.mark.parametrize("field, value", [("sections", {"section": "01"}), ("completed_courses", "CS101")])
def test_bug04_wrong_container_types_get_one_clear_error(api, field, value):
    headers = api.headers_for()
    doc = {"courses": [{"code": "CS201", "title": "DS"}]}
    if field == "sections":
        doc["courses"][0]["sections"] = value
        expected = "courses[0].sections"
    else:
        doc[field] = value
        expected = "completed_courses"
    r = api.upload_json(headers, doc)
    assert r.status_code == 400
    assert [d["field"] for d in r.json()["details"]] == [expected]


def test_bug05_boolean_seats_rejected(api):
    headers = api.headers_for()
    r = api.upload_json(headers, {"courses": [{"code": "CS201", "title": "DS",
                                               "sections": [{"section": "01", "seats": True}]}]})
    assert r.status_code == 400


@pytest.mark.parametrize("q", ["%", "_", "%%", "\\"])
def test_bug06_like_wildcards_are_matched_literally(client, student, q):
    body = client.get("/courses", params={"q": q}, headers=student).json()
    assert body["total"] == 0


def test_bug07_blank_semester_rejected(client, student):
    r = client.post("/plans", headers=student, json={"semester": "   "})
    assert r.status_code == 400 and r.json()["details"][0]["field"] == "semester"
