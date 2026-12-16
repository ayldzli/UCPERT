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
    assert r.json()["error"] == "Some fields are missing or invalid."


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


# ---------- BUG-14 … BUG-26: found in the code review of 15 Dec 2026 ----------


def test_bug14_upload_does_not_block_other_requests(client, student, sample_curriculum, monkeypatch):
    """A slow upload must not freeze the server: /health answers while the upload is still parsing."""
    import json
    import time

    import anyio
    import httpx2

    from app.services import curriculum_parser

    real = curriculum_parser.parse_and_validate

    def slow_parse(*args):
        time.sleep(0.8)  # stands in for a big PDF/Excel file
        return real(*args)

    monkeypatch.setattr(curriculum_parser, "parse_and_validate", slow_parse)
    finished = {}

    async def scenario():
        transport = httpx2.ASGITransport(app=client.app)
        async with httpx2.AsyncClient(transport=transport, base_url="http://test") as ac:

            async def upload():
                files = {"file": ("c.json", json.dumps(sample_curriculum).encode(), "application/json")}
                r = await ac.post("/curriculum/upload", headers=student, files=files)
                finished["upload"] = (time.perf_counter(), r.status_code)

            async def health():
                await anyio.sleep(0.1)  # the upload is already running
                r = await ac.get("/health")
                finished["health"] = (time.perf_counter(), r.status_code)

            async with anyio.create_task_group() as tg:
                tg.start_soon(upload)
                tg.start_soon(health)

    anyio.run(scenario)
    assert finished["upload"][1] == 201 and finished["health"][1] == 200
    assert finished["health"][0] < finished["upload"][0], "/health had to wait for the upload"


@pytest.mark.parametrize(
    "change, field",
    [
        (lambda d: d["courses"][0].update(category={"x": 1}), "courses[0].category"),
        (lambda d: d["courses"][0].update(title=["Intro"]), "courses[0].title"),
        (lambda d: d["courses"][0].update(code=101), "courses[0].code"),
        (lambda d: d["courses"][0]["sections"][0].update(instructor=["Dr. Kaya"]), "courses[0].sections[0].instructor"),
        (
            lambda d: d["courses"][0]["sections"][0]["meetings"][0].update(location={"room": 1}),
            "courses[0].sections[0].meetings[0].location",
        ),
        (lambda d: d.update(program=123), "program"),
    ],
    ids=["category", "title", "code", "instructor", "location", "program"],
)
def test_bug15_wrong_field_types_are_400_field_errors_not_503(api, sample_curriculum, change, field):
    headers = api.headers_for()
    change(sample_curriculum)
    r = api.upload_json(headers, sample_curriculum)
    assert r.status_code == 400, r.text
    assert field in [d["field"] for d in r.json()["details"]]


def test_bug16_repeated_completed_course_keeps_best_grade(api, client, sample_curriculum):
    headers = api.headers_for()
    sample_curriculum["completed_courses"] = [
        {"code": "CS101", "grade": "FF"},
        {"code": "CS101", "grade": "BB"},  # retaken
        {"code": "cs 101", "grade": "CC"},
    ]
    r = api.upload_json(headers, sample_curriculum)
    assert r.status_code == 201, r.text
    assert r.json()["completed_course_count"] == 1
    plan = api.new_plan(headers)
    api.add(headers, plan, api.section_id(headers, "CS201"))
    warnings = client.get(f"/plans/{plan}/prerequisites", headers=headers).json()["warnings"]
    assert not [w for w in warnings if w["requires"] == "CS101"]  # BB counts, not FF


@pytest.mark.parametrize("value", ["false", "true", 1, 0])
def test_bug17_is_elective_must_be_a_real_boolean(api, sample_curriculum, value):
    headers = api.headers_for()
    sample_curriculum["courses"][0]["is_elective"] = value
    r = api.upload_json(headers, sample_curriculum)
    assert r.status_code == 400
    assert r.json()["details"] == [{"field": "courses[0].is_elective", "message": "is_elective must be true or false."}]


def test_bug18_student_sees_the_advisor_comment(api, client, student):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    token = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"}).json()[
        "share_token"
    ]
    client.post(f"/shared/{token}/review", headers=advisor, json={"comment": "Take MATH221 next term."})
    assert client.get(f"/plans/{plan}", headers=student).json()["advisor_comment"] == "Take MATH221 next term."
    listed = next(p for p in client.get("/plans", headers=student).json() if p["id"] == plan)
    assert listed["advisor_comment"] == "Take MATH221 next term." and listed["status"] == "reviewed"


def test_bug19_advisor_inbox_and_student_share_list(api, client, student):
    advisor = api.headers_for(email="hoca@yildiz.edu.tr", role="advisor", full_name="Dr. Aydin")
    other = api.headers_for(email="other@yildiz.edu.tr", role="advisor")
    plan = api.new_plan(student)
    api.add(student, plan, api.section_id(student, "CS201"))
    token = client.post(f"/plans/{plan}/share", headers=student, json={"advisor_email": "hoca@yildiz.edu.tr"}).json()[
        "share_token"
    ]

    shares = client.get(f"/plans/{plan}/shares", headers=student).json()
    assert [(s["share_token"], s["advisor"], s["advisor_name"]) for s in shares] == [
        (token, "hoca@yildiz.edu.tr", "Dr. Aydin")
    ]
    inbox = client.get("/shared", headers=advisor).json()
    assert [(i["share_token"], i["plan_id"], i["student"]["name"]) for i in inbox] == [(token, plan, "Ece Yilmaz")]
    assert client.get("/shared", headers=other).json() == []
    assert client.get("/shared", headers=student).status_code == 403  # students have no inbox

    client.delete(f"/plans/{plan}/share/{token}", headers=student)
    assert client.get(f"/plans/{plan}/shares", headers=student).json() == []
    assert client.get("/shared", headers=advisor).json() == []


@pytest.mark.parametrize("code", [None, "", "wrong-code"])
def test_bug20_advisor_registration_needs_the_code(api, code):
    r = api.register(email="fake@yildiz.edu.tr", role="advisor", advisor_code=code)
    assert r.status_code == 403
    assert r.json()["details"][0]["field"] == "advisor_code"
    assert api.login(email="fake@yildiz.edu.tr").status_code == 401  # no account was created


def test_bug20_advisor_registration_with_code_and_students_need_no_code(api):
    assert api.register(email="hoca@yildiz.edu.tr", role="advisor").json()["role"] == "advisor"  # helper sends code
    assert api.register(email="ece2@std.yildiz.edu.tr").json()["role"] == "student"


def test_bug21_unknown_email_still_runs_the_password_hash(api, monkeypatch):
    from app.services import security

    calls = []
    real = security.verify_password
    monkeypatch.setattr(security, "verify_password", lambda p, s: calls.append(s) or real(p, s))
    api.register()
    assert api.login(password="Wrong-pass1").status_code == 401
    assert api.login(email="nobody@yildiz.edu.tr").status_code == 401
    assert len(calls) == 2  # same expensive work for both, so timing does not reveal accounts


@pytest.mark.parametrize(
    "change, field, message",
    [
        (
            lambda d: d["courses"][2]["sections"].append(dict(d["courses"][2]["sections"][0])),
            "courses[2].sections[2].section",
            "Section 01 appears twice in CS201.",
        ),
        (
            lambda d: d["courses"][2].update(prerequisites=["CS201"]),
            "courses[2].prerequisites[0]",
            "CS201 cannot be its own prerequisite.",
        ),
    ],
    ids=["duplicate-section", "self-prerequisite"],
)
def test_bug22_duplicate_sections_and_self_prerequisites_rejected(api, sample_curriculum, change, field, message):
    headers = api.headers_for()
    change(sample_curriculum)
    r = api.upload_json(headers, sample_curriculum)
    assert r.status_code == 400
    assert {"field": field, "message": message} in r.json()["details"]


def test_bug23_plan_from_replaced_curriculum_is_flagged(api, client, student, sample_curriculum):
    plan = api.new_plan(student)
    old_section = api.section_id(student, "CS201")
    api.add(student, plan, old_section)
    assert api.upload_json(student, sample_curriculum).status_code == 201  # new curriculum replaces the old one

    body = client.get(f"/plans/{plan}", headers=student).json()
    assert body["outdated_section_ids"] == [old_section] and "replaced" in body["message"]
    assert client.get("/plans", headers=student).json()[0]["outdated"] is True
    r = client.get(f"/plans/{plan}/sections/{old_section}/alternatives", headers=student)
    assert r.status_code == 409 and "replaced" in r.json()["error"]  # was a confusing 404
    # Removing and re-adding from the current curriculum clears the flag
    assert client.delete(f"/plans/{plan}/sections/{old_section}", headers=student).status_code == 204
    api.add(student, plan, api.section_id(student, "CS201"))
    assert client.get(f"/plans/{plan}", headers=student).json()["outdated_section_ids"] == []


def test_bug24_validation_message_does_not_claim_fields_are_missing(client, student):
    r = client.post("/plans", headers=student, json={"semester": 2026})
    assert r.status_code == 400
    assert r.json()["error"] == "Some fields are missing or invalid."


def test_bug25_sessions_are_stored_hashed_and_old_ones_cleaned_up(api, client, db_session):
    from app import models
    from app.services.auth_service import token_digest

    api.register()
    first = api.login().json()["access_token"]
    client.post("/auth/logout", headers={"Authorization": f"Bearer {first}"})
    second = api.login().json()["access_token"]

    stored = [s.token for s in db_session.query(models.SessionToken).all()]
    assert first not in stored and second not in stored  # no usable tokens in the database
    assert stored == [token_digest(second)]  # the revoked session was removed at the next login
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {second}"}).status_code == 200


# ---------- BUG-27: requests froze for ~30 s at 100 users (connection-pool hold-and-wait deadlock) ----------


def test_bug27_get_db_is_async_so_teardown_needs_no_thread():
    import inspect

    from app.database import get_db

    assert inspect.isasyncgenfunction(get_db)


def test_bug27_current_user_gives_the_connection_back_before_the_endpoint(api, db_session):
    from app.deps import current_user
    from app.services.auth_service import AuthService, SessionRepository, UserRepository

    api.register()
    token = api.login().json()["access_token"]
    auth = AuthService(UserRepository(db_session), SessionRepository(db_session))
    request = type("R", (), {"state": type("S", (), {})()})()

    user = current_user(request, token, auth, db_session)

    assert not db_session.in_transaction()  # connection is back in the pool
    assert user.role == "student" and user.email == "ece@std.yildiz.edu.tr"  # still usable, nothing expired
    assert request.state.user_id == user.id


def test_bug27_login_does_not_hold_a_connection_while_hashing(api, db_session, monkeypatch):
    from app.services import security

    seen = []
    real = security.verify_password
    api.register()

    def spy(password, stored):
        seen.append(db_session.in_transaction())
        return real(password, stored)

    monkeypatch.setattr(security, "verify_password", spy)
    assert api.login().status_code == 200
    assert seen == [False]


def test_bug27_exhausted_pool_answers_503_quickly(client, student, monkeypatch):
    from sqlalchemy.exc import TimeoutError as PoolTimeout

    from app.services.auth_service import AuthService

    def busy(self, token):
        raise PoolTimeout("QueuePool limit reached")

    monkeypatch.setattr(AuthService, "resolve", busy)
    r = client.get("/plans", headers=student)
    assert r.status_code == 503
    assert r.json()["error"] == "The server is busy right now. Please try again in a moment."
    assert r.headers["Retry-After"] == "2"


# ---------- Review 15 Dec: CORS on middleware answers, one plan per semester, common passwords ----------

ORIGIN = {"Origin": "http://localhost:3000"}


@pytest.mark.parametrize("url", ["/courses?q=%00", "/shared/%00"], ids=["query", "path"])
def test_middleware_errors_carry_cors_headers(client, url):
    # Without them the browser hides the answer and the app can only say "Cannot reach the server".
    r = client.get(url, headers=ORIGIN)
    assert r.status_code == 400
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_unhandled_error_500_carries_cors_headers(client, student, monkeypatch):
    from app.services import plan_service

    def boom(*args, **kwargs):
        raise RuntimeError("unexpected")

    monkeypatch.setattr(plan_service, "list_plans", boom)
    r = client.get("/plans", headers={**student, **ORIGIN})
    assert r.status_code == 500 and "request_id" in r.json()
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_second_plan_with_the_same_semester_is_409(api, client, student):
    api.new_plan(student, semester="Fall 2026")
    r = client.post("/plans", headers=student, json={"semester": "  fall 2026 "})
    assert r.status_code == 409
    assert r.json()["error"] == "You already have a plan called fall 2026."
    assert r.json()["details"][0]["field"] == "semester"
    assert len(client.get("/plans", headers=student).json()) == 1


def test_rename_to_another_plans_semester_is_409_but_own_name_is_fine(api, client, student):
    first = api.new_plan(student, semester="Fall 2026")
    second = api.new_plan(student, semester="Spring 2027")
    assert client.patch(f"/plans/{second}", headers=student, json={"semester": "FALL 2026"}).status_code == 409
    assert client.patch(f"/plans/{first}", headers=student, json={"semester": "fall 2026"}).status_code == 200


def test_same_semester_name_is_fine_for_different_students(api, client, student):
    other = api.headers_for(email="other@std.yildiz.edu.tr")
    api.new_plan(student, semester="Fall 2026")
    assert client.post("/plans", headers=other, json={"semester": "Fall 2026"}).status_code == 201


@pytest.mark.parametrize("password", ["password", "Password123", "12345678", "QWERTY123"])
def test_common_password_is_rejected_at_registration(api, password):
    r = api.register(password=password)
    assert r.status_code == 400
    assert r.json()["details"] == [
        {"field": "password", "message": "This password is too common. Choose one that is harder to guess."}
    ]


def test_common_password_is_rejected_on_password_change(client, student):
    r = client.post(
        "/auth/password", headers=student, json={"current_password": "Secret123!", "new_password": "password1"}
    )
    assert r.status_code == 400
    assert r.json()["error"] == "The new password is too common."
    assert r.json()["details"][0]["field"] == "new_password"


def test_bug10_password_hashing_runs_at_most_n_at_once(monkeypatch):
    """BUG-10: a burst of logins used every CPU core for password hashing and conflict checks waited. Hashes now
    queue behind PASSWORD_HASH_CONCURRENCY slots; the rest of the CPU stays free (probe: p95 640 → 170–270 ms)."""
    import threading
    import time

    from app.services import security

    monkeypatch.setattr(security, "_hash_slots", threading.BoundedSemaphore(2))
    running, peak, lock = 0, 0, threading.Lock()

    def slow_pbkdf2(*args):
        nonlocal running, peak
        with lock:
            running += 1
            peak = max(peak, running)
        time.sleep(0.05)
        with lock:
            running -= 1
        return b"\0" * 32

    monkeypatch.setattr(security.hashlib, "pbkdf2_hmac", slow_pbkdf2)
    threads = [threading.Thread(target=security.hash_password, args=("Secret123!",)) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert peak == 2  # 8 logins at once, never more than 2 hashing


def test_bug10_hashing_still_verifies_after_the_limit():
    from app.services import security

    stored = security.hash_password("Secret123!", iterations=1000)
    assert security.verify_password("Secret123!", stored)
    assert not security.verify_password("wrong", stored)
