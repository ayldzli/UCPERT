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
    r = api.upload_json(
        headers,
        {"courses": [{"code": "CS201", "title": "DS", "sections": [{"section": "01", "meetings": ["MON 9-10"]}]}]},
    )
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
    r = api.upload_json(
        headers, {"courses": [{"code": "CS201", "title": "DS", "sections": [{"section": "01", "seats": True}]}]}
    )
    assert r.status_code == 400


@pytest.mark.parametrize("q", ["%", "_", "%%", "\\"])
def test_bug06_like_wildcards_are_matched_literally(client, student, q):
    body = client.get("/courses", params={"q": q}, headers=student).json()
    assert body["total"] == 0


@pytest.mark.parametrize(
    "meetings",
    [
        [("MON", "09:00", "09:50"), ("MON", "09:00", "09:50")],  # same meeting twice
        [("MON", "09:00", "10:50"), ("MON", "10:00", "11:00")],  # overlapping meetings
    ],
    ids=["duplicate", "overlapping"],
)
def test_bug11_section_with_self_overlapping_meetings_is_rejected(api, meetings):
    # Found by the Hypothesis property tests: such a section was accepted, then every clash
    # with it was reported twice ("2 overlapping meetings" for one).
    doc = {
        "courses": [
            {
                "code": "CS201",
                "title": "DS",
                "sections": [{"section": "01", "meetings": [{"day": d, "start": s, "end": e} for d, s, e in meetings]}],
            }
        ]
    }
    r = api.upload_json(api.headers_for(), doc)
    assert r.status_code == 400
    assert r.json()["details"][0]["field"] == "courses[0].sections[0].meetings[1]"
    assert "overlaps this section's other meeting" in r.json()["details"][0]["message"]


def test_bug11_same_times_on_different_days_are_still_fine(api):
    doc = {
        "courses": [
            {
                "code": "CS201",
                "title": "DS",
                "sections": [
                    {
                        "section": "01",
                        "meetings": [
                            {"day": "MON", "start": "09:00", "end": "09:50"},
                            {"day": "WED", "start": "09:00", "end": "09:50"},
                        ],
                    }
                ],
            }
        ]
    }
    assert api.upload_json(api.headers_for(), doc).status_code == 201


def test_bug07_blank_semester_rejected(client, student):
    r = client.post("/plans", headers=student, json={"semester": "   "})
    assert r.status_code == 400 and r.json()["details"][0]["field"] == "semester"
