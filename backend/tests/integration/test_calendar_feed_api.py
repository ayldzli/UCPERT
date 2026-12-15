"""API tests – calendar subscription links (beyond the SRS): POST/GET/DELETE /plans/{id}/calendar-feed and the public
GET /calendar/{token}.ics that calendar apps fetch."""

from urllib.parse import urlsplit

import pytest
from icalendar import Calendar

from app import models
from app.services import calendar_feed_service as feeds

pytestmark = pytest.mark.integration


@pytest.fixture
def plan(api, student):
    plan_id = api.new_plan(student)
    api.add(student, plan_id, api.section_id(student, "MATH221"))
    return plan_id


def _make(client, headers, plan_id, **body):
    r = client.post(f"/plans/{plan_id}/calendar-feed", headers=headers, json=body or None)
    assert r.status_code == 201, r.text
    return r.json()


def _path(link: dict) -> str:
    return urlsplit(link["url"]).path


def _summaries(text: str) -> set[str]:
    return {str(e["SUMMARY"]) for e in Calendar.from_ical(text).walk("VEVENT")}


def test_making_a_link_returns_every_form_of_it_once(client, student, plan):
    link = _make(client, student, plan, start="2027-02-15", weeks=12)
    assert link["url"].startswith("http://localhost:8000/calendar/") and link["url"].endswith(".ics")
    assert link["webcal_url"] == link["url"].replace("http://", "webcal://")
    assert link["google_url"] == "https://www.google.com/calendar/render?cid=" + link["webcal_url"]
    assert link["reachable_by_google"] is False  # localhost: Google cannot fetch it
    assert link["exists"] is True and link["start"] == "2027-02-15" and link["weeks"] == 12
    status = client.get(f"/plans/{plan}/calendar-feed", headers=student).json()
    assert status["exists"] is True and "url" not in status  # the link is shown only when made
    assert status["last_fetched_at"] is None


def test_calendar_apps_fetch_the_feed_without_logging_in(client, student, plan, db_session):
    link = _make(client, student, plan, start="2027-02-15")
    r = client.get(_path(link))
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/calendar")
    assert r.headers["x-robots-tag"] == "noindex"
    assert any(s.startswith("MATH 221") or s.startswith("MATH221") for s in _summaries(r.text))
    first = min(e["DTSTART"].dt for e in Calendar.from_ical(r.text).walk("VEVENT"))
    assert first.date().isoformat() >= "2027-02-15"
    assert client.get(f"/plans/{plan}/calendar-feed", headers=student).json()["last_fetched_at"] is not None


def test_feed_follows_plan_changes_and_keeps_its_start_date(api, client, student, plan):
    link = _make(client, student, plan, start="2027-02-15")
    before = client.get(_path(link)).text
    api.add(student, plan, api.section_id(student, "ENG210"))
    after = client.get(_path(link)).text
    assert len(_summaries(after)) == len(_summaries(before)) + 1
    starts = lambda text: sorted(e["DTSTART"].dt for e in Calendar.from_ical(text).walk("VEVENT"))  # noqa: E731
    assert set(starts(before)) <= set(starts(after))  # existing events did not move


def test_default_start_is_next_monday_and_14_weeks(client, student, plan):
    link = _make(client, student, plan)
    assert link["start"] == feeds.next_monday().isoformat() and link["weeks"] == 14


def test_new_link_replaces_the_old_one(client, student, plan):
    old = _make(client, student, plan)
    new = _make(client, student, plan)
    assert old["url"] != new["url"]
    assert client.get(_path(old)).status_code == 404
    assert client.get(_path(new)).status_code == 200


def test_removing_the_link_stops_it(client, student, plan):
    link = _make(client, student, plan)
    assert client.delete(f"/plans/{plan}/calendar-feed", headers=student).status_code == 204
    assert client.get(_path(link)).status_code == 404
    assert client.get(f"/plans/{plan}/calendar-feed", headers=student).json()["exists"] is False
    assert client.delete(f"/plans/{plan}/calendar-feed", headers=student).status_code == 404


def test_deleting_the_plan_or_the_account_removes_the_link(api, client, student, plan, db_session):
    link = _make(client, student, plan)
    assert client.delete(f"/plans/{plan}", headers=student).status_code == 204
    assert client.get(_path(link)).status_code == 404
    other = api.new_plan(student, semester="Spring 2027")
    link2 = _make(client, student, other)
    r = client.request("DELETE", "/auth/me", headers=student, json={"password": "Secret123!"})
    assert r.status_code == 204
    assert client.get(_path(link2)).status_code == 404
    assert db_session.query(models.CalendarFeed).count() == 0


@pytest.mark.parametrize("token", ["short", "x" * 101, "abc.def-ghi-jkl-mno-pqr", "A" * 43])
def test_unknown_or_malformed_tokens_are_404(client, token):
    assert client.get(f"/calendar/{token}.ics").status_code == 404


def test_only_the_plan_owner_manages_its_link(api, client, student, plan):
    other = api.headers_for(email="mert@std.yildiz.edu.tr")
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    assert client.post(f"/plans/{plan}/calendar-feed", headers=other).status_code == 403
    assert client.get(f"/plans/{plan}/calendar-feed", headers=other).status_code == 403
    assert client.post(f"/plans/{plan}/calendar-feed", headers=advisor).status_code == 403
    assert client.post(f"/plans/{plan}/calendar-feed").status_code == 401
    assert client.post("/plans/9999/calendar-feed", headers=student).status_code == 404


@pytest.mark.parametrize("body", [{"weeks": 0}, {"weeks": 31}, {"start": "15/02/2027"}, {"weeks": "many"}])
def test_link_details_are_validated(client, student, plan, body):
    assert client.post(f"/plans/{plan}/calendar-feed", headers=student, json=body).status_code == 400


def test_google_can_reach_only_an_https_internet_address(monkeypatch):
    monkeypatch.setattr(feeds, "PUBLIC_API_URL", "https://api.ucpert.example.org")
    link = feeds.links("tok123")
    assert link["reachable_by_google"] is True
    assert link["webcal_url"] == "webcal://api.ucpert.example.org/calendar/tok123.ics"
    monkeypatch.setattr(feeds, "PUBLIC_API_URL", "https://127.0.0.1:8443")
    assert feeds.links("tok123")["reachable_by_google"] is False
