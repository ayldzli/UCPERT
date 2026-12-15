"""API tests – term credit range (beyond the SRS): optional "credit_limits" in the curriculum file, server defaults,
and the warning in GET /plans/{id}."""

import copy

import pytest

from app import config, models

pytestmark = pytest.mark.integration


@pytest.fixture
def limited(sample_curriculum):
    doc = copy.deepcopy(sample_curriculum)
    doc["credit_limits"] = {"min": 6, "max": 8}
    return doc


def _upload(api, headers, doc):
    r = api.upload_json(headers, doc)
    assert r.status_code == 201, r.text


def test_plan_reports_under_inside_and_over_the_files_range(api, client, limited):
    headers = api.headers_for(email="ayse@std.yildiz.edu.tr")
    _upload(api, headers, limited)
    plan = api.new_plan(headers)
    assert client.get(f"/plans/{plan}", headers=headers).json()["credit_limits"] == {
        "min": 6,
        "max": 8,
        "status": "ok",  # an empty plan is never "under"
    }
    api.add(headers, plan, api.section_id(headers, "ENG210"))  # 3 credits
    assert client.get(f"/plans/{plan}", headers=headers).json()["credit_limits"]["status"] == "under"
    api.add(headers, plan, api.section_id(headers, "MATH221"))  # +4 = 7
    assert client.get(f"/plans/{plan}", headers=headers).json()["credit_limits"]["status"] == "ok"
    api.add(headers, plan, api.section_id(headers, "CS112"))  # +3 = 10
    body = client.get(f"/plans/{plan}", headers=headers).json()
    assert body["total_credits"] == 10 and body["credit_limits"]["status"] == "over"


def test_without_a_range_there_is_no_check(client, student, api):
    plan = api.new_plan(student)
    assert client.get(f"/plans/{plan}", headers=student).json()["credit_limits"] is None


def test_server_defaults_apply_when_the_file_has_no_range(client, student, api, monkeypatch):
    monkeypatch.setattr(config, "TERM_MAX_CREDITS", 3)
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "MATH221"))
    assert client.get(f"/plans/{plan}", headers=student).json()["credit_limits"] == {
        "min": None,
        "max": 3,
        "status": "over",
    }


def test_the_files_range_wins_over_the_defaults(api, client, limited, monkeypatch):
    monkeypatch.setattr(config, "TERM_MAX_CREDITS", 1)
    headers = api.headers_for(email="ayse@std.yildiz.edu.tr")
    _upload(api, headers, limited)
    assert client.get(f"/plans/{api.new_plan(headers)}", headers=headers).json()["credit_limits"]["max"] == 8


@pytest.mark.parametrize(
    "limits, field, message",
    [
        ("12-24", "credit_limits", 'Credit limits must be an object like {"min": 12, "max": 24}.'),
        ({"min": -1}, "credit_limits.min", "Use a whole number from 0 to 100."),
        ({"max": 12.5}, "credit_limits.max", "Use a whole number from 0 to 100."),
        ({"max": True}, "credit_limits.max", "Use a whole number from 0 to 100."),
        ({"min": 20, "max": 10}, "credit_limits.max", "The maximum must not be below the minimum."),
    ],
)
def test_bad_ranges_are_field_errors(api, student, sample_curriculum, limits, field, message):
    doc = {**sample_curriculum, "credit_limits": limits}
    r = api.upload_json(student, doc)
    assert r.status_code == 400
    assert {"field": field, "message": message} in r.json()["details"]


def test_account_deletion_removes_the_range(api, client, limited, db_session):
    headers = api.headers_for(email="ayse@std.yildiz.edu.tr")
    _upload(api, headers, limited)
    assert db_session.query(models.CurriculumCreditLimits).count() == 1
    r = client.request("DELETE", "/auth/me", headers=headers, json={"password": "Secret123!"})
    assert r.status_code == 204
    assert db_session.query(models.CurriculumCreditLimits).count() == 0
