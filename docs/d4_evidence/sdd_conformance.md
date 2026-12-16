# SDD conformance – implementation vs. design (D3)

How the first-release backend matches `docs/UCPERT_D3_SDD.pdf`. ✅ = implemented as designed ·
◐ = implemented differently on purpose (reason given) · ⏳ = later / outside the backend.
Fig. 1 (architecture) was checked in Backend Step 13; the UML diagrams (Figs. 2–14) in Backend Step 18.
Test names refer to `backend/tests/` (`unit/…` or `integration/…`).

## Fig. 1 – System architecture

| SDD element | Implementation | Status | Notes |
|---|---|---|---|
| **Browser layer** – student workspace UI, advisor review view | `frontend/` (Next.js) | ⏳ | Frontend A/B walkthroughs |
| **Gateway** – HTTPS/TLS, reverse proxy | Deployment configuration | ⏳ | Not part of the code; set up when hosted (NFR-SEC-05) |
| **Gateway** – CORS policy | `app/main.py` (`CORSMiddleware`, `CORS_ORIGINS` setting) | ✅ | Default allows `http://localhost:3000` |
| **Gateway** – rate limiting | `app/services/rate_limiter.py`, `POST /auth/login` | ◐ | Limits **failed logins** per IP + email (5 / 60 s → 429). Not every request per IP: a campus or lab often shares one public IP. Count is per worker process (PR #6) |
| **Gateway** – JSON/multipart REST routing | `app/routers/*` (auth, curriculum, courses, plans, recommendations, sharing) | ✅ | Multipart only for curriculum upload |
| **Auth & Access Service** – hashing, sessions, role access | `services/auth_service.py`, `services/security.py`, `deps.py` | ✅ | PBKDF2-SHA256 with per-user salt; DB-backed session tokens revoked on logout; `current_student` / `current_advisor` role checks |
| **Curriculum Service** – JSON/PDF parser + validator | `services/curriculum_parser.py`, `services/catalogue_service.py` | ✅ | Every error reported with its field path; Excel is added later as a feature beyond the SRS (Step 14) |
| **Catalogue Service** – browse, search by code/name | `services/catalogue_service.py`, `routers/courses.py` | ✅ | LIKE wildcards escaped (BUG-06) |
| **Conflict Engine** – overlap check < 200 ms, alternatives | `services/conflict_engine.py` | ✅ | Pure functions; load test on a laptop (PostgreSQL 19): p95 79 ms at 50 users, 150 ms at 75; the 30 s stalls at 100 users were a pool deadlock, fixed (BUG-27) |
| **Prerequisites & Electives** – rule checks, suggestions | `services/prerequisite_validator.py`, `services/elective_recommender.py` | ✅ | Turkish letter-grade scale; suggestions carry reasons and section ids |
| **Sharing Service** | `services/sharing_service.py`, `routers/sharing.py` | ✅ | Moved out of the router into its own service in PR #5 |
| **Data** – PostgreSQL (users, courses, plans) | `app/models.py`, `app/database.py` | ✅ | SQLite fallback for local development and fast tests; full suite also runs on PostgreSQL 19 in CI |
| **Data** – temporary upload buffer (JSON/PDF) | Uploaded file read **in memory**, validated, only valid data stored | ◐ | Nothing half-checked is ever written, so AD-1 "keep existing data" holds without a buffer table. Failed uploads are still recorded in `curriculum_uploads` with the error |
| **DevOps** – GitHub repo, branch/PR flow | `main` / `dev` / `feature/*`, PRs into `dev` | ✅ | Branch protection: 1 approval + `test` check on `dev` and `main` |
| **DevOps** – automated tests (pytest, unit + API) | `backend/tests/` | ✅ | Unit tests mock dependencies; API tests via TestClient |
| **DevOps** – CI + linting (GitHub Actions) | `.github/workflows/backend-tests.yml` | ✅ | `uv sync --locked` → Ruff lint/format → tests on SQLite (coverage ≥ 80 %) → tests on PostgreSQL |
| **DevOps** – docs (README, OpenAPI) | `backend/README.md`; FastAPI OpenAPI at `/docs` | ✅ | Plus `docs/walkthroughs/API_CONTRACT.md` for the frontend |

### Deliberate deviations (for the report)
1. **Rate limiting** counts failed logins per IP + email instead of all requests per IP – protects against password
   guessing without locking out users who share a network.
2. **Upload buffer**: no separate buffer storage – validation happens in memory before anything is saved, which gives
   the same guarantee the SDD's buffer was for (AD-1, NFR-REL-03/04).
3. **SQLite fallback** alongside PostgreSQL – only for local development and fast isolated tests; production and CI
   use PostgreSQL.


## Figs. 2–3 – Use cases (UC-1, UC-2)

| Use case | Endpoint(s) | Tests | Status |
|---|---|---|---|
| Register Account | `POST /auth/register` | `integration/test_auth_api.py` (201, 400 ×2, 409), `unit/test_auth_service.py` | ✅ |
| Log In / Log Out | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | `test_login_*`, `test_logout_ends_session`, rate-limit tests | ✅ |
| Upload Curriculum «include» Validate Curriculum | `POST /curriculum/upload` | `test_upload_*` (JSON/PDF/XLSX 201, 400, 415, 401), `unit/test_curriculum_parser.py`, `unit/test_curriculum_xlsx.py` | ✅ |
| View Course Catalogue «extend» Search Courses | `GET /courses?q=` | `test_catalogue_*`, `test_search_*` | ✅ |
| Build Weekly Schedule «include» Detect Time Conflicts | `POST/DELETE /plans/{id}/sections`, `GET /plans/{id}`, `GET /plans/{id}/conflicts` | `integration/test_plans_api.py`, `unit/test_conflict_engine.py` | ✅ |
| Find Alternative Section «extend» | `GET /plans/{id}/sections/{sid}/alternatives`; also inside the 409 body | `test_alternatives_*`, `test_find_alternatives_*` | ✅ |
| Check Prerequisites | `GET /plans/{id}/prerequisites` | `test_prerequisite_warnings`, `unit/test_prerequisite_validator.py` | ✅ |
| View Elective Suggestions | `GET /recommendations/electives` | `test_elective_*`, `unit/test_elective_recommender.py` | ✅ |
| Share Draft Plan | `POST/DELETE /plans/{id}/share` | `test_share_*`, `unit/test_sharing_service.py` | ✅ |
| Review Shared Schedule (advisor) | `GET /shared/{token}`, `POST /shared/{token}/review` | `test_share_and_advisor_review_flow`, `test_shared_plan_not_visible_*` | ✅ |

## Figs. 4–6 – Class diagrams (CD-1, CD-2, CD-3)

| SDD class · member | Implementation | Status | Notes |
|---|---|---|---|
| **User** `userId: UUID`, `email`, `passwordHash` | `models.User` (`id`, `email`, `password_hash`) | ◐ | Integer ids instead of UUIDs (simpler, indexed); ids are never guessable alone – every request is checked against the logged-in owner (403) |
| User `authenticate(pwd)` | `security.verify_password` + `AuthService.login` | ✅ | Same error for unknown email and wrong password |
| **Session** `token`, `expiresAt`, `invalidate()` | `models.SessionToken`, `SessionRepository.revoke` | ✅ | 12 h expiry; `test_resolve_rejects_invalid_sessions` (expired/revoked) |
| **Student** / **AcademicAdvisor** (subclasses of User) | One `User` table with a `role` column (`student` / `advisor`) | ◐ | Single-table design; role checks in `deps.current_student/current_advisor` (`test_advisor_cannot_use_student_endpoints`) |
| Student `studentNumber`, `department` | `User.student_number`, `User.department` | ✅ | |
| Student `completedCourses: List<String>` | `models.CompletedCourse` (code **+ grade**) | ◐ | Grades are needed for `PrerequisiteRule.minGrade`; a list of codes alone could not check them |
| Student `sharePlan(advisorId)` | `SharingService.share(plan, advisor_email)` | ◐ | Students know their advisor's email, not an internal id |
| AcademicAdvisor `facultyId` | – | ⏳ | **Not stored yet.** Adding it needs a schema change; there are no DB migrations yet (tables are created on start-up), so existing local databases would need recreating – left for after D4 |
| AcademicAdvisor `reviewPlan(token)` | `SharingService.shared_view` + `submit_review` | ✅ | Split into "view" and "submit review" |
| AcademicAdvisor sees what was shared; Student reads the review | `GET /shared` (inbox), `GET /plans/{id}/shares`, `advisor_comment` in `GET /plans/{id}` | ✅ | Added after the code review (BUG-18, BUG-19): before, the advisor needed the token by other means and the comment was never shown to the student |
| **SharePermission** `shareToken`, `isRevoked`, `verifyAccess(user)` | `models.SharePermission`, `SharingService.verified` | ✅ | `test_verified_rejects_invalid_access` (unknown, revoked, other advisor) |
| **CurriculumUpload** `uploadId: UUID`, `fileFormat: Enum(JSON,PDF)`, `status`, `validate()` | `models.CurriculumUpload`, `curriculum_parser.validate_curriculum` | ◐ | Integer id; `file_format` also allows `XLSX` (Excel, beyond the SRS) |
| **Course** `courseCode`, `title`, `credits`, `isElective`, `getSections()` | `models.Course` (+ `category`), `Course.sections` relationship | ✅ | `category` added for elective interests |
| **PrerequisiteRule** `requiredCode`, `minGrade`, `isSatisfied(history)` | `models.PrerequisiteRule`, `prerequisite_validator.is_satisfied / meets` | ✅ | Turkish letter-grade scale; `test_meets_grade_scale` (10 cases) |
| **CourseSection** `sectionCode`, `instructor`, `availableSeats`, `hasMeetingTimes()` | `models.CourseSection`, `SectionInfo.has_meeting_times` | ✅ | |
| **TimeSlot** `dayOfWeek`, `startTime: Time`, `endTime: Time`, `overlapsWith(other)` | `models.TimeSlot` (times stored as `"HH:MM"`), `conflict_engine.Slot.overlaps_with` | ◐ | `"HH:MM"` text is validated on upload and converted to minutes for comparison; `test_slot_overlap_boundaries` (6 cases incl. back-to-back) |
| **DraftPlan** `planId: UUID`, `semester`, `status: PlanStatus`, `addSection()/removeSection()` | `models.DraftPlan`, `plan_service.add_section/remove_section` | ◐ | Integer id; statuses exactly as SM-1 |
| **ConflictEngine** `maxLatencyMs = 200`, `detectConflicts`, `findAlternatives` | `conflict_engine.detect_conflicts`, `find_alternatives` | ◐ | 200 ms is enforced by tests, not stored as an attribute: `test_detection_is_fast_for_a_full_week` + Locust (p95 79 ms at 50 users, 150 ms at 75) |
| **ConflictReport** `sectionA`, `sectionB`, `overlapInterval` | `conflict_engine.ConflictItem` (`section_a`, `section_b`, `day`, `start`, `end`) | ✅ | Interval split into day + start + end |
| **PrerequisiteValidator** `checkCourse(course, history): bool`, `getUnmetWarnings(plan)` | `prerequisite_validator.check_course`, `unmet_warnings` | ◐ | `check_course` returns the list of unmet rules instead of a bool, so warnings can say *which* course and grade |
| **ElectiveRecommender** `ruleSet: List<EligibilityRule>`, `suggestElectives(student, plan)` | `elective_recommender.recommend(candidates, history, plan, interests)` | ◐ | Rules are fixed in code (eligibility: prerequisites, time fit, seats, not already taken; ranking: interest +3, builds on completed +2, category taken +1, fits +1), not a configurable list |

## Figs. 7–9 – Sequence diagrams (SD-1, SD-2, SD-3)

| Diagram step | Implementation | Status | Notes |
|---|---|---|---|
| SD-1 `POST /curriculum/upload` → parse & validate → save | `routers/curriculum.py` | ◐ | Success returns **201 Created** (SDD: 200 OK) – a new resource is created |
| SD-1 unsupported format / missing fields → **400** + clear details | 400 for invalid content; **415** for an unsupported file type | ◐ | 415 is the HTTP status meant for wrong file types; both carry `{error, details[]}` |
| SD-2 `POST /plans/sections` → `detectConflicts(<200ms)` | `POST /plans/{id}/sections` | ◐ | Plan id in the path (a student can have several plans) |
| SD-2 overlap → ConflictReport + alternative sections | **409** with `details.conflicts` + `details.alternatives`; nothing saved | ✅ | `test_add_conflicting_section_returns_409_with_details_and_alternative` |
| SD-2 no conflict → INSERT PlannedSection → 200 + timetable | **201** with the updated timetable | ◐ | Plus optional `force: true` to keep a conflicting section (plan → Has Conflicts) – resolves the SD-2 vs SM-1 inconsistency (BUG-09) |
| SD-3 `GET /recommendations/electives` → load history & pool → check prerequisites → ranked list | `routers/recommendations.py` → `elective_recommender.recommend` | ◐ | Ineligible electives are left out rather than returned with warnings; each suggestion lists its reasons |

## Figs. 10–12 – Activity diagrams (AD-1, AD-2, AD-3)

| Decision / action | Covered by | Status |
|---|---|---|
| AD-1 Format? (JSON/PDF) – invalid → report error | `test_upload_unsupported_type_returns_415`, `test_unsupported_file_type_is_rejected` | ✅ |
| AD-1 Required fields valid? No → report error **& keep existing data** | `test_upload_missing_fields_returns_400_and_keeps_previous_curriculum`, `test_store_curriculum_rolls_back_on_database_error` | ✅ |
| AD-1 Yes → save catalogue & confirm ready | `test_upload_valid_json_returns_201` (+ PDF, XLSX) | ✅ |
| AD-2 Section times missing → "Time Unavailable" (not conflict-free) | `test_missing_meeting_times_are_flagged_not_conflict_free`, `test_missing_meeting_times_is_not_reported_as_conflict_free` | ✅ |
| AD-2 Overlap? Yes → highlight conflict & show alternatives | `test_add_conflicting_section_returns_409_*`, `test_find_alternatives_*` | ✅ |
| AD-2 Overlap? No → add to plan & update timetable | `test_add_section_returns_201_and_updates_timetable` | ✅ |
| AD-3 Load curriculum & history → filter uncompleted electives → verify prereqs & time fit → rank | `test_excludes_completed_unmet_prereq_clashing_and_full_courses`, `test_ranks_interest_matches_first_and_explains_why`, `test_elective_suggestions_skip_courses_that_clash_with_plan` | ✅ |

## Figs. 13–14 – State machines (SM-1, SM-2)

| Transition | Implementation | Covered by | Status |
|---|---|---|---|
| SM-1 Empty → Valid Draft (addSection) | `plan_service.refresh_status` | `test_status_empty_valid_and_conflict_transitions` | ✅ |
| SM-1 Valid Draft → Has Conflicts (overlapDetected) | same (via `force: true`) | same + `test_force_add_conflict_marks_plan_has_conflicts` | ✅ |
| SM-1 Has Conflicts → Valid Draft (resolve / remove) | same | `test_remove_section_updates_conflicts` | ✅ |
| SM-1 → Shared (sharePlan) | `SharingService.share` | `test_share_creates_permission_and_marks_plan_shared` | ✅ |
| SM-1 Shared → Reviewed (review) | `SharingService.submit_review` | `test_submit_review_marks_plan_reviewed_with_comment`, `test_share_and_advisor_review_flow` | ✅ |
| SM-1 *(not in the diagram)* editing a Shared/Reviewed plan | Status is recomputed → Valid Draft / Has Conflicts | – | ◐ Design choice: an edited plan is a new draft; the student shares it again |
| SM-2 Uploaded → Validating | Transient (one request), not stored | – | ◐ |
| SM-2 Validating → Active [valid] · Active → Superseded (newUpload) · → Validation Failed [invalid] · reUpload | `catalogue_service.store_curriculum`, `record_failed_upload` | `test_upload_lifecycle_states_are_stored` (added in Step 18) | ✅ |

## Open items found in this review
1. **`AcademicAdvisor.facultyId` is not stored** (CD-1). Needs a schema change; do it together with introducing DB migrations (e.g. Alembic) after D4.
2. **Status codes differ from SD-1/SD-2** (201 instead of 200, 415 for wrong type, 409 for overlap). The code follows HTTP conventions; update the SDD rather than the code.
3. **SM-1 does not say what happens when a shared/reviewed plan is edited.** Current behaviour: it becomes a draft again. Add the transition to the SDD.
