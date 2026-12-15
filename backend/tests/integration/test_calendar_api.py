"""API tests – GET /plans/{id}/calendar.ics (beyond the SRS)."""

import pytest
from icalendar import Calendar

pytestmark = pytest.mark.integration


def test_calendar_download_for_own_plan(api, client, student):
    plan = api.new_plan(student, semester="Fall 2026")
    api.add(student, plan, api.section_id(student, "CS201"))
    r = client.get(f"/plans/{plan}/calendar.ics", headers=student, params={"start": "2026-09-21", "weeks": 14})
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/calendar")
    assert r.headers["content-disposition"] == 'attachment; filename="ucpert-fall-2026.ics"'
    events = Calendar.from_ical(r.text).walk("VEVENT")
    assert len(events) == 3  # CS201 meets Mon, Wed, Fri
    assert {str(e["SUMMARY"]) for e in events} == {"CS201 Data Structures"}


def test_calendar_default_start_is_a_monday(api, client, student):
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    events = Calendar.from_ical(client.get(f"/plans/{plan}/calendar.ics", headers=student).text).walk("VEVENT")
    assert min(e.decoded("DTSTART") for e in events).weekday() == 0


@pytest.mark.parametrize(
    "params", [{"weeks": 0}, {"weeks": 31}, {"start": "not-a-date"}], ids=["0-weeks", "31-weeks", "bad-date"]
)
def test_calendar_rejects_bad_parameters(api, client, student, params):
    plan = api.new_plan(student)
    assert client.get(f"/plans/{plan}/calendar.ics", headers=student, params=params).status_code == 400


def test_calendar_only_for_the_owner(api, client, student):
    plan = api.new_plan(student)
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    assert client.get(f"/plans/{plan}/calendar.ics", headers=other).status_code == 403
    assert client.get(f"/plans/{plan}/calendar.ics", headers=advisor).status_code == 403
    assert client.get(f"/plans/{plan}/calendar.ics").status_code == 401
    assert client.get("/plans/999999/calendar.ics", headers=student).status_code == 404
