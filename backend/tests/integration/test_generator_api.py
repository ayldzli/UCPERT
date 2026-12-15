"""API tests – POST /plans/{id}/generate and PUT /plans/{id}/sections (beyond the SRS)."""

import pytest

pytestmark = pytest.mark.integration


def gen(client, headers, plan, **body):
    return client.post(f"/plans/{plan}/generate", headers=headers, json=body)


def test_generate_returns_a_timetable_without_overlaps(api, client, student):
    plan = api.new_plan(student)
    r = gen(client, student, plan, courses=["MATH221", "psy 101"])
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["problems"] == [] and body["truncated"] is False
    best = body["results"][0]
    assert [(s["course"], s["section"]) for s in best["sections"]] == [("MATH221", "01"), ("PSY101", "02")]
    assert best["sections"][1]["meetings"][0] == {"day": "MON", "start": "12:00", "end": "12:50"}
    assert best["violations"] == [] and best["days_on_campus"] == 5
    # Nothing is saved by generating.
    assert client.get(f"/plans/{plan}", headers=student).json()["course_count"] == 0


def test_full_sections_are_left_out_unless_asked(api, client, student):
    plan = api.new_plan(student)
    only = gen(client, student, plan, courses=["CS201"]).json()["results"]
    assert [r["sections"][0]["section"] for r in only] == ["01"]  # CS201-02 has 0 seats
    both = gen(client, student, plan, courses=["CS201"], include_full=True).json()["results"]
    assert sorted(r["sections"][0]["section"] for r in both) == ["01", "02"]


def test_preferences_are_reported(api, client, student):
    plan = api.new_plan(student)
    body = gen(client, student, plan, courses=["CS201"], earliest_start="10:00", free_days=["fri"]).json()
    v = body["results"][0]["violations"]
    assert "CS201: class at 09:00 on Mon (before 10:00)" in v and "CS201: class on Fri, which you wanted free" in v


@pytest.mark.parametrize(
    "body, field",
    [
        ({"courses": []}, "courses"),
        ({"courses": ["CS201"], "earliest_start": "9"}, "earliest_start"),
        ({"courses": ["CS201"], "free_days": ["FUNDAY"]}, "free_days"),
        ({"courses": ["NOPE999"]}, "courses[0]"),
        ({"courses": ["CS201", "cs 201"]}, "courses[1]"),
        ({"courses": ["CS201"], "max_results": 11}, "max_results"),
    ],
)
def test_generate_validates_input(api, client, student, body, field):
    plan = api.new_plan(student)
    r = gen(client, student, plan, **body)
    assert r.status_code == 400 and r.json()["details"][0]["field"] == field


def test_generate_is_only_for_your_own_plan(api, client, student):
    plan = api.new_plan(student)
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    assert gen(client, other, plan, courses=["CS201"]).status_code == 403


def test_replace_sections_sets_the_plan_in_one_go(api, client, student):
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS101"))
    best = gen(client, student, plan, courses=["MATH221", "PSY101"]).json()["results"][0]
    r = client.put(f"/plans/{plan}/sections", headers=student, json={"section_ids": best["section_ids"]})
    assert r.status_code == 200 and r.json()["conflicts"] == []
    timetable = r.json()["plan"]
    assert timetable["course_count"] == 2 and timetable["status"] == "valid_draft"
    # Same sections again (they are already in the plan) is fine.
    again = client.put(f"/plans/{plan}/sections", headers=student, json={"section_ids": best["section_ids"]})
    assert again.status_code == 200 and again.json()["plan"]["course_count"] == 2
    # Empty list empties the plan.
    empty = client.put(f"/plans/{plan}/sections", headers=student, json={"section_ids": []})
    assert empty.json()["plan"]["status"] == "empty"


def test_replace_sections_rules(api, client, student):
    plan = api.new_plan(student)
    a, b = api.section_id(student, "CS201", "01"), api.section_id(student, "CS201", "02")
    r = client.put(f"/plans/{plan}/sections", headers=student, json={"section_ids": [a, b]})
    assert r.status_code == 400 and "CS201 is listed twice" in r.json()["details"][0]["message"]
    assert client.put(f"/plans/{plan}/sections", headers=student, json={"section_ids": [999999]}).status_code == 404
    # Overlaps are allowed when chosen explicitly, and reported.
    m, p = api.section_id(student, "MATH221"), api.section_id(student, "PSY101", "01")
    clash = client.put(f"/plans/{plan}/sections", headers=student, json={"section_ids": [m, p]})
    assert clash.status_code == 200 and clash.json()["conflicts"] and clash.json()["plan"]["status"] == "has_conflicts"
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    assert client.put(f"/plans/{plan}/sections", headers=other, json={"section_ids": []}).status_code == 403
