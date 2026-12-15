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


# ---------- BUG-12: out-of-range ids crashed the database (found by Schemathesis) ----------

TOO_BIG = [2_147_483_648, 9_223_372_036_854_775_808]  # just over PostgreSQL INTEGER; over 64-bit


@pytest.mark.parametrize("value", TOO_BIG)
@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/plans/{v}"),
        ("get", "/plans/{v}/conflicts"),
        ("get", "/plans/{v}/prerequisites"),
        ("get", "/plans/{v}/sections/1/alternatives"),
        ("get", "/plans/1/sections/{v}/alternatives"),
        ("delete", "/plans/{v}/sections/1"),
        ("delete", "/plans/{v}/share/abc"),
        ("get", "/recommendations/electives?plan_id={v}"),
        ("get", "/courses?offset={v}"),
    ],
)
def test_bug12_out_of_range_ids_return_400_not_500(client, student, method, path, value):
    r = getattr(client, method)(path.format(v=value), headers=student)
    assert r.status_code == 400, r.text
    assert r.json()["error"] == "Request is missing required fields."


@pytest.mark.parametrize("value", TOO_BIG)
def test_bug12_out_of_range_section_id_in_body_returns_400(api, client, student, value):
    plan = api.new_plan(student)
    assert client.post(f"/plans/{plan}/sections", headers=student, json={"section_id": value}).status_code == 400
    assert client.post(f"/plans/{value}/sections", headers=student, json={"section_id": 1}).status_code == 400
    assert client.post(f"/plans/{value}/share", headers=student, json={"advisor_email": "x@y.z"}).status_code == 400


def test_bug12_largest_valid_id_is_a_normal_404(client, student):
    assert client.get("/plans/2147483647", headers=student).status_code == 404


# ---------- BUG-13: NUL characters and over-long text crashed PostgreSQL (found by Schemathesis) ----------


def test_bug13_nul_in_search_or_path_returns_400(api, client, student):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    for r in (
        client.get("/courses", params={"q": "cs\x00201"}, headers=student),  # the case Schemathesis found
        client.get("/recommendations/electives", params={"interests": "ai\x00"}, headers=student),
        client.get("/shared/abc%00def", headers=advisor),
        client.delete("/plans/1/share/abc%00", headers=student),
    ):
        assert r.status_code == 400, r.text
        assert r.json()["details"] == [{"field": "url", "message": "NUL characters are not allowed."}]


@pytest.mark.parametrize(
    "path, body, field",
    [
        ("/auth/register", {"email": "a@b.co", "password": "Secret123!", "full_name": "Ece\x00"}, "full_name"),
        ("/auth/login", {"email": "a\x00@b.co", "password": "Secret123!"}, "email"),
    ],
)
def test_bug13_nul_in_json_body_returns_400_with_field(client, path, body, field):
    r = client.post(path, json=body)
    assert r.status_code == 400
    assert any(d["field"] == field and "NUL" in d["message"] for d in r.json()["details"])


def test_bug13_nul_in_plan_and_sharing_bodies(api, client, student):
    plan = api.new_plan(student)
    assert client.post("/plans", headers=student, json={"semester": "Fall\x002026"}).status_code == 400
    r = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca\x00@yildiz.edu.tr"})
    assert r.status_code == 400


def test_bug13_nul_in_curriculum_names_the_field(api, sample_curriculum):
    sample_curriculum["courses"][2]["title"] = "Data\x00Structures"
    r = api.upload_json(api.headers_for(), sample_curriculum)
    assert r.status_code == 400
    assert r.json()["details"] == [{"field": "courses[2].title", "message": "NUL characters are not allowed."}]


@pytest.mark.parametrize(
    "change, field",
    [
        (lambda d: d["courses"][0].update(title="x" * 201), "courses[0].title"),
        (lambda d: d["courses"][0].update(category="x" * 61), "courses[0].category"),
        (lambda d: d["courses"][0]["sections"][0].update(instructor="x" * 121), "courses[0].sections[0].instructor"),
        (lambda d: d["courses"][0]["sections"][0].update(section="x" * 11), "courses[0].sections[0].section"),
        (lambda d: d.update(program="x" * 121), "program"),
    ],
    ids=["title", "category", "instructor", "section", "program"],
)
def test_bug13_over_long_curriculum_text_is_a_field_error(api, sample_curriculum, change, field):
    # Before: accepted by the validator, then failed on save in PostgreSQL with a misleading 503
    change(sample_curriculum)
    r = api.upload_json(api.headers_for(), sample_curriculum)
    assert r.status_code == 400
    assert field in [d["field"] for d in r.json()["details"]]


def test_bug13_over_long_registration_fields_are_field_errors(client):
    r = client.post(
        "/auth/register",
        json={"email": "a@b.co", "password": "Secret123!", "full_name": "E", "student_number": "1" * 31},
    )
    assert r.status_code == 400 and r.json()["details"][0]["field"] == "student_number"


def test_bug13_database_data_error_safety_net_returns_400(client, student, monkeypatch):
    # Anything the explicit checks miss must still be a 400, never a 500
    from sqlalchemy.exc import DataError

    from app.services import catalogue_service

    def broken(*args, **kwargs):
        raise DataError("SELECT …", {}, Exception("value out of range"))

    monkeypatch.setattr(catalogue_service, "search_courses", broken)
    r = client.get("/courses", headers=student)
    assert r.status_code == 400
    assert r.json() == {"error": "The request contains a value that cannot be stored or searched."}
