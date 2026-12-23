"""API tests – GET /recommendations/electives and advisor sharing (US-15, UC-2, FR-04)."""

import pytest

pytestmark = pytest.mark.integration


def test_elective_suggestions_respect_prereqs_and_rank_by_interest(client, student):
    r = client.get("/recommendations/electives", params={"interests": "ai"}, headers=student)
    assert r.status_code == 200
    codes = [s["code"] for s in r.json()["suggestions"]]
    assert codes[0] == "CS318"  # ai interest + builds on CS112
    assert "CS341" not in codes  # needs CS201 and MATH221
    assert all(s["reasons"] for s in r.json()["suggestions"])


def test_elective_answer_lists_the_curriculums_own_categories(client, student):
    body = client.get("/recommendations/electives", headers=student).json()
    # the planner builds its interest buttons from these, so they follow the uploaded curriculum
    assert body["categories"] == ["ai", "arts", "social", "software"]


def test_elective_suggestions_skip_courses_that_clash_with_plan(api, client, student):
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "MATH221"))  # TUE/THU 10:00-11:00
    api.add(student, plan, api.section_id(student, "CS315"))  # THU 15:00-17:50
    body = client.get("/recommendations/electives", params={"plan_id": plan}, headers=student).json()
    psy = next(s for s in body["suggestions"] if s["code"] == "PSY101")
    assert psy["fitting_sections"] == ["02"]  # 01 clashes with MATH221
    assert "CS315" not in [s["code"] for s in body["suggestions"]]  # already planned


def test_elective_suggestion_section_id_can_be_added_to_plan(api, client, student):
    # Arrange
    plan = api.new_plan(student)
    body = client.get("/recommendations/electives", params={"plan_id": plan, "interests": "ai"}, headers=student).json()
    first = body["suggestions"][0]
    # Assert – ids are ints and line up with the section codes
    assert isinstance(first["fitting_section_ids"], list) and all(
        isinstance(i, int) for i in first["fitting_section_ids"]
    )
    assert len(first["fitting_section_ids"]) == len(first["fitting_sections"])
    # Act – the id goes straight into the add-section endpoint (what the planner's "Add" button does)
    r = api.add(student, plan, first["fitting_section_ids"][0])
    # Assert
    assert r.status_code == 201
    assert any(b["course"] == first["code"] for day in r.json()["plan"]["days"].values() for b in day)


def test_elective_suggestions_unavailable_without_electives(api, client):
    headers = api.headers_for()
    api.upload_json(headers, {"courses": [{"code": "CS201", "title": "Data Structures"}]})
    body = client.get("/recommendations/electives", headers=headers).json()
    assert body["available"] is False and "No elective courses" in body["message"]


def test_elective_suggestions_require_login(client):
    assert client.get("/recommendations/electives").status_code == 401


def test_share_and_advisor_review_flow(api, client, student):
    # Arrange
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor", full_name="Dr. Aydin")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS341"))
    # Act – student shares, advisor reviews
    share = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"})
    token = share.json()["share_token"]
    view = client.get(f"/shared/{token}", headers=advisor)
    review = client.post(f"/shared/{token}/review", headers=advisor, json={"comment": "Take CS201 first."})
    # Assert
    assert share.status_code == 201 and share.json()["status"] == "shared"
    assert view.status_code == 200 and view.json()["student"]["student_number"] == "21011001"
    assert len(view.json()["prerequisite_warnings"]) == 2
    assert review.json()["status"] == "reviewed"


def test_shared_plan_not_visible_to_other_advisor_or_after_revoke(api, client, student):
    api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    other_adv = api.headers_for(email="other@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    token = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"}).json()[
        "share_token"
    ]
    assert client.get(f"/shared/{token}", headers=other_adv).status_code == 403
    assert client.get(f"/shared/{token}", headers=student).status_code == 403  # students are not advisors
    assert client.delete(f"/plans/{plan}/share/{token}", headers=student).status_code == 204
    advisor = api.headers_for(email="hoca2@yildiz.edu.tr", role="advisor")
    assert client.get(f"/shared/{token}", headers=advisor).status_code == 404


def test_sharing_twice_with_the_same_advisor_reuses_the_link(api, client, student):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    first = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"})
    again = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": " HOCA@yildiz.edu.tr "})
    assert first.json()["already_shared"] is False
    assert again.json()["already_shared"] is True
    assert again.json()["share_token"] == first.json()["share_token"]
    assert len(client.get("/shared", headers=advisor).json()) == 1
    assert len(client.get(f"/plans/{plan}/shares", headers=student).json()) == 1


def test_revoking_the_last_share_ends_the_shared_status(api, client, student):
    api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    api.headers_for(email="hoca2@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    tokens = [
        client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": email}).json()["share_token"]
        for email in ("hoca@yildiz.edu.tr", "hoca2@yildiz.edu.tr")
    ]
    client.delete(f"/plans/{plan}/share/{tokens[0]}", headers=student)
    assert client.get(f"/plans/{plan}", headers=student).json()["status"] == "shared"  # hoca2 still has it
    client.delete(f"/plans/{plan}/share/{tokens[1]}", headers=student)
    assert client.get(f"/plans/{plan}", headers=student).json()["status"] == "valid_draft"
    assert [p["status"] for p in client.get("/plans", headers=student).json()] == ["valid_draft"]


def test_a_reviewed_plan_stays_reviewed_when_the_link_is_revoked(api, client, student):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    token = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"}).json()[
        "share_token"
    ]
    client.post(f"/shared/{token}/review", headers=advisor, json={"comment": "Fine."})
    client.delete(f"/plans/{plan}/share/{token}", headers=student)
    body = client.get(f"/plans/{plan}", headers=student).json()
    assert body["status"] == "reviewed" and body["advisor_comment"] == "Fine."


def test_cannot_share_empty_plan_or_with_unknown_advisor(api, client, student):
    plan = api.new_plan(student)
    assert (
        client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "x@yildiz.edu.tr"}).status_code
        == 400
    )
    api.add(student, plan, api.section_id(student, "CS201"))
    assert (
        client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "x@yildiz.edu.tr"}).status_code
        == 404
    )


def test_advisor_cannot_use_student_endpoints(api, client):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    assert client.post("/plans", headers=advisor, json={"semester": "Fall 2026"}).status_code == 403
