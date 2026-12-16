# Backend walkthrough – Steps 1–32

**Owner:** backend developer · **Area:** `backend/`, `.github/workflows/backend-tests.yml`, `docs/`
**Read first:** [README.md](README.md) (rules + who waits for whom) and [API_CONTRACT.md](API_CONTRACT.md).

> **AI agent instructions:** do exactly one step at a time, in order. Run the "Done when" check, show the output
> to your human, and wait for confirmation before the next step. Do not edit anything under `frontend/`.
> Every behaviour change needs a test. Run `uv run ruff check . && uv run pytest` in `backend/` before every commit
> (Ruff from Step 7 on).

Current state: FastAPI backend implementing the SDD (auth, curriculum JSON/PDF upload, catalogue, plans, conflict engine,
prerequisites, electives, advisor sharing), Excel upload, admin API, logging, account/plan extras, calendar export,
381 tests (171 unit + 210 API, 15 Dec 2026), 97 % coverage, Locust load test, all merged into `dev`.
The step numbers below keep the counts they had when each step was written (e.g. "135 passed" in Step 1).

### Step 1 · Set your git identity and fix the commit author
- **Branch:** `feature/backend-d4-tests`
- **Do:**
  1. `git config --global user.name "<your name>"` and `git config --global user.email "<email used on GitHub>"`.
  2. The D4 commit was made with a placeholder author. Re-author it as you:
     `git commit --amend --reset-author --no-edit`
  3. `git log -2 --format='%an <%ae> %s'` – the top commit must show your name.
- **Done when:** the D4 commit shows your GitHub name and email.

### Step 2 · Run everything locally once
- **Do:**
  1. Install **uv** once (see `backend/README.md` → Setup): Windows PowerShell
     `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`, then reopen the terminal and
     check `uv --version`.
  2. `cd backend && uv sync` – installs the Python version from `.python-version` and the exact versions in `uv.lock`.
     No virtual environment to activate.
  3. `uv run pytest` → expect **135 passed** and no warnings about `httpx`.
  4. `uv run pytest --cov=app --cov-report=term-missing` → expect ~97 %.
  5. `uv run uvicorn app.main:app --reload`, open `http://localhost:8000/docs`, register a user, log in, upload
     `docs/curriculum_template.json`, search courses. Stop the server.
  6. Delete the generated `ucpert_dev.db` if you don't need it (it is git-ignored).
- **Done when:** all tests pass on your machine and you have clicked through the API once.

### Step 3 · Bring `dev` up to date and push your branch
- **Branch:** `feature/backend-d4-tests`
- **Note:** `dev` (and a branch called `feature`) already exist on GitHub but point at an old October commit, behind
  `main`. `dev` must start from the current `main`.
- **Do:**
  1. `git fetch origin`
  2. Fast-forward `dev` to `main` (it is an ancestor, so nothing is lost):
     `git push origin origin/main:dev` – if it is refused, check with `git log origin/dev..origin/main` and
     `git log origin/main..origin/dev` (the second must be empty) before doing anything else.
  3. The old `feature` branch duplicates the old `dev`: after checking `git log origin/main..origin/feature` is empty,
     delete it: `git push origin --delete feature`.
  4. `git checkout feature/backend-d4-tests && git rebase origin/dev` (should be a no-op).
  5. `git push -u origin feature/backend-d4-tests`.
- **Done when:** on GitHub, `dev` shows the same latest commit as `main`, and `feature/backend-d4-tests` is visible.

### Step 4 · Open the backend PR into `dev`
- **Do:**
  1. On GitHub: New pull request, base `dev` ← compare `feature/backend-d4-tests`.
  2. Title: `D4: FastAPI backend, unit/API tests, load test, TPI draft`.
  3. Description: what is included (link `backend/README.md`), how to run tests, and the walkthrough link
     `docs/walkthroughs/README.md`.
  4. Wait for the `backend-tests` workflow to finish – it must be green.
  5. Ask one teammate to approve (they can approve once they have finished their Step 3), then **squash and merge**.
- **Done when:** the PR is merged into `dev` with a green check.

### Step 5 · Turn on branch protection
- **Depends:** Step 4
- **Do:**
  1. GitHub → Settings → Branches → Add branch protection rule (or Rules → Rulesets), pattern `dev`:
     - Require a pull request before merging, **1 approval**
     - Require status checks to pass → select `test` (from backend-tests). Add the `frontend` check after Frontend A Step 14 merges.
     - Block force pushes, do not allow deletions.
  2. Repeat for `main`.
  3. Screenshot the settings page → save as `docs/d4_evidence/branch_protection.png`.
  4. Post in the group chat: "dev is ready – start Frontend A Step 4 / Frontend B Step 4 tomorrow; read docs/walkthroughs/README.md".
- **Done when:** a direct `git push origin dev` is rejected, and the team has the message.

### Step 6 · Add `GET /plans` (list my plans) ⟶ needed by Frontend B Step 13 – do this first after Step 5
- **Branch:** `feature/backend-plans-list`
- **Why:** the planner page must find the student's existing plan; today there is no list endpoint.
- **Do:**
  1. **Test first** – in `tests/integration/test_plans_api.py` add:
     - `test_list_plans_returns_own_plans_newest_first` – create 2 plans, `GET /plans` → 200, list of 2,
       newest first, each item has `id, semester, status, course_count`.
     - `test_list_plans_empty` – new student → `[]`.
     - `test_list_plans_excludes_other_students` – student B sees none of A's plans.
     - `test_list_plans_requires_login` – 401.
  2. Run them → they fail (404/405).
  3. In `app/services/plan_service.py` add `list_plans(db, user)` returning plans for `owner_id == user.id`
     ordered by `id desc`.
  4. In `app/routers/plans.py` add `@router.get("")` returning
     `[{"id", "semester", "status", "course_count": len(plan.entries)}]`. Use `selectinload(DraftPlan.entries)`
     to avoid one query per plan.
  5. Run the full suite.
  6. PR → `dev`, tell Frontend B it's merged.
- **Done when:** 4 new tests pass, PR merged, API_CONTRACT.md section "GET /plans" matches the real response.

### Step 7 · Add Ruff (lint + format)
- **Branch:** `feature/backend-ruff`
- **Do:**
  1. Add the Ruff settings to the existing `backend/pyproject.toml`:
     ```toml
     [tool.ruff]
     line-length = 120
     target-version = "py312"

     [tool.ruff.lint]
     select = ["E", "F", "W", "I", "B", "UP", "SIM", "S"]
     ignore = ["S101"]          # assert is fine in tests

     [tool.ruff.lint.per-file-ignores]
     "tests/**" = ["S105", "S106"]   # hard-coded test passwords are fake
     "performance/**" = ["S311"]     # random in load test is fine
     ```
  2. `uv add --dev ruff` (updates `pyproject.toml` and `uv.lock` – commit both).
  3. `uv run ruff check .` – read the findings. Fix with `uv run ruff check . --fix`, fix the rest by hand.
     Do **not** silence a rule unless you can explain why in a comment.
  4. `uv run ruff format .` then `git diff --stat` (formatting only).
  5. `uv run pytest` – still 135+ passed.
  6. Screenshot `uv run ruff check . && uv run ruff format --check .` showing "All checks passed!" →
     `docs/d4_evidence/ruff_clean.png`.
- **Done when:** `uv run ruff check .` and `uv run ruff format --check .` both pass and tests are green.

### Step 8 · Return section ids in elective suggestions ⟶ needed by Frontend B Step 24
- **Branch:** `feature/backend-ruff` (same PR) or its own
- **Do:**
  1. Test first: in `tests/integration/test_recommendations_and_sharing_api.py` assert each suggestion has
     `fitting_section_ids` (list of ints) and that the id can be posted to `/plans/{id}/sections` (201).
  2. In `elective_recommender.Suggestion` add `fitting_section_ids: list[int]` filled from `s.section_id`.
  3. Unit test in `tests/unit/test_elective_recommender.py` that ids line up with `fitting_sections`.
  4. Update API_CONTRACT.md (remove the "until then" note).
- **Done when:** tests pass and Frontend B is told the field exists.

### Step 9 · Update the CI workflow (paths + Ruff)
- **Branch:** same PR as Step 7
- **Do:**
  1. In `.github/workflows/backend-tests.yml`:
     - **no** `paths` filter on `pull_request`: branch protection requires the `test` check, and a check that never
       starts (because a PR only touches `frontend/` or `docs/`) would block that PR forever
     - keep `push: branches: [main, dev]`
     - add a step after `uv sync --locked` and before the tests: `name: Lint` → `run: uv run ruff check . && uv run ruff format --check .`
  2. Keep both test steps (SQLite with `--cov-fail-under=80`, then PostgreSQL).
- **Done when:** the PR shows the Lint step and both test steps green.

### Step 10 · Merge and capture CI evidence
- **Depends:** Step 7 … Step 9
- **Do:**
  1. Get 1 approval, squash-merge into `dev`.
  2. Screenshot the PR page with green checks + approval → `docs/d4_evidence/pr_checks.png`.
  3. Screenshot Actions → the run's job log with Lint/Tests steps → `docs/d4_evidence/ci_run.png`.
- **Done when:** both screenshots saved (commit them in the next PR).

### Step 11 · Move sharing logic into a Sharing Service (SDD Fig. 1 gap)
- **Branch:** `feature/backend-sharing-service`
- **Do:**
  1. Create `app/services/sharing_service.py` with `SharingService(db)` methods:
     `share(plan, student, advisor_email)`, `revoke(plan_id, token, student)`, `verified(token, advisor)`,
     `submit_review(token, advisor, comment)`. Move the logic out of `app/routers/sharing.py`;
     routers only parse input and call the service.
  2. Unit tests `tests/unit/test_sharing_service.py` with a `MagicMock` db (like
     `test_plan_and_catalogue_services.py`): empty plan → ValidationFailed; unknown advisor → NotFound;
     revoked token → NotFound; wrong advisor → Forbidden; review sets status `reviewed`.
  3. Existing API tests must pass unchanged (behaviour must not change).
- **Done when:** ≥5 new unit tests, all API tests unchanged and green. You now have **7** unit-tested components.

### Step 12 · Rate-limit failed logins (SDD Fig. 1 gap)
- **Branch:** `feature/backend-rate-limit`
- **Do:**
  1. `app/services/rate_limiter.py`: in-memory sliding-window limiter (no new library),
     `RateLimiter(max_attempts=5, window_seconds=60, clock=time.monotonic)` with `is_blocked`, `hit`, `retry_after`,
     `reset`, `clear`; injectable clock for tests; old keys are forgotten so memory stays bounded.
  2. Key = **client IP + email** and only **failed** logins count. Per-IP-only would lock out a whole lab or campus
     sharing one public IP. A successful login resets the counter.
  3. `POST /auth/login`: if blocked → `TooManyRequests` (**429**, `Retry-After` header,
     `"Too many failed login attempts. Try again in a minute."`) **before** the slow password check runs.
  4. Settings `LOGIN_RATE_LIMIT` (5) and `LOGIN_RATE_WINDOW` (60 s) in `app/config.py`; an autouse fixture in
     `tests/conftest.py` clears the limiter between tests.
  5. Tests: 7 unit (fake clock: limit, window expiry, retry-after countdown, independent keys, reset, memory, key format)
     and 4 API (6th failure → 429; correct password also refused while blocked; success resets; another student on the
     same network is not blocked).
  6. `backend/README.md` (per-process limitation) and API_CONTRACT.md (429 on `/auth/login`) updated.
- **Done when:** tests pass on SQLite and PostgreSQL; PR merged.

### Step 13 · Record SDD deviations
- **Branch:** any open backend branch
- **Do:** create `docs/d4_evidence/sdd_conformance.md` with one table row per SDD element and its status. Start with
  the Step-1 results: gateway (CORS ✅, rate limiting ✅ after Step 12 – failed logins per IP + email, in memory per
  worker process; HTTPS/proxy = deployment), services ✅,
  Sharing Service ✅ after Step 11, **upload buffer = deliberate deviation** (file validated in memory, only valid data
  stored; satisfies AD-1 "keep existing data"), CI/linting ✅ after Step 9.
- **Done when:** the file exists; Step 18 extends it.

### Step 14 · Excel (.xlsx) curriculum upload – parser
- **Branch:** `feature/backend-excel-upload`
- **Note:** Excel is a feature **beyond the SRS** (the SRS stays unchanged). Say so in the report (Step 26).
- **Do:**
  1. `uv add openpyxl` (runtime dependency; commit `pyproject.toml` + `uv.lock`).
  2. In `app/services/curriculum_parser.py`:
     - `detect_format`: `.xlsx` filename or content type
       `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` → `"XLSX"`.
       Do **not** detect by the `PK` magic bytes (a .docx also starts with `PK`).
     - `parse_xlsx_bytes(data)`: open with `openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)`,
       first sheet; find the header row whose first cell is `Code` (case-insensitive); columns in this order:
       `Code | Title | Credits | Type | Prerequisites | Section | Meetings | Seats` – the same layout as the PDF format
       (`Type` = `core` or `elective[:category]`, `Prerequisites` = `CS101, MATH121` or `-`,
       `Meetings` = `MON 09:00-09:50; WED 09:00-09:50` or `-`).
       Skip empty rows. Group rows by code into courses with sections (reuse `_parse_meetings`).
       Optional second sheet `Completed` with columns `Code | Grade`.
     - Corrupt file → `ValidationFailed("The Excel file could not be read.")`.
     - Keep row numbers: store the first row number of each course; when `validate_curriculum` raises, rewrite
       `courses[i]...` fields to `Row <n>: ...` so students can find the cell.
  3. `parse_and_validate` dispatches `"XLSX"` to the new parser. Update the 415 message to
     ".json, .pdf or .xlsx".
- **Done when:** a hand-made .xlsx uploads through `/docs` and the catalogue shows its courses.

### Step 15 · Excel tests + move the "unsupported type" example
- **Depends:** Step 14
- **Do:**
  1. In `tests/unit/test_curriculum_parser.py` add a helper `make_xlsx(rows, completed=None)` (build with openpyxl
     in memory) and tests: valid workbook parsed (sections grouped, meetings split); header row not first;
     empty rows skipped; bad time reported with `Row n`; corrupt bytes → "could not be read"; `Completed` sheet read.
  2. API test: upload `.xlsx` → 201 `format: "XLSX"`.
  3. Replace `.xlsx` as the *unsupported* example everywhere with `.docx`
     (`test_unsupported_file_type_is_rejected` parametrize, `test_upload_unsupported_type_returns_415`).
  4. Run full suite + Ruff.
- **Done when:** ≥6 new Excel tests pass, no test still treats .xlsx as unsupported.

### Step 16 · Excel template + docs
- **Depends:** Step 14
- **Do:**
  1. Add `backend/scripts/make_excel_template.py` that converts `docs/curriculum_template.json` to
     `docs/curriculum_template.xlsx` (so the two templates never drift). Run it, commit the .xlsx.
  2. Document the Excel layout in the parser docstring and `backend/README.md`.
  3. Update API_CONTRACT.md "Accepted" line. Tell Frontend A to add `.xlsx` to the upload `accept` attribute.
  4. PR → `dev`.
- **Done when:** template uploads successfully; PR merged.

### Step 17 · Develop on PostgreSQL locally
- **Do:**
  1. Install PostgreSQL 19, the same version CI uses (Windows/macOS installer from postgresql.org, or `docker run -d --name ucpert-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:19`).
     On Windows add `C:\Program Files\PostgreSQL\19\bin` to `Path` so `psql` and `createdb` work in PowerShell.
  2. `createdb -U postgres ucpert_db` and `createdb -U postgres ucpert_test` (or via pgAdmin).
  3. Copy `backend/.env.example` to `backend/.env` (git-ignored) and put your own password in both URLs –
     the API and the tests read it automatically, so you no longer need `$env:` lines in every new window.
     (Shell variables still win over the file.)
  4. Run the API on PostgreSQL and click through `/docs` once.
  5. `TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/ucpert_test uv run pytest`
     (PowerShell: `$env:TEST_DATABASE_URL="…"; uv run pytest`)
- **Done when:** all tests pass on your local PostgreSQL.

### Step 18 · Finish the SDD walk-through (steps 2–7)
- **Do:** for each SDD section add rows to `docs/d4_evidence/sdd_conformance.md`:
  1. **Use cases UC-1/UC-2** – each use case → endpoint(s) → test file.
  2. **Class diagrams CD-1…CD-3** – each class/attribute/method → model or service. Known differences to record:
     `Student`/`AcademicAdvisor` are one `User` table with a `role` column; `ConflictReport` is
     `ConflictItem` in `conflict_engine.py`; `UploadStatus` stores `active | failed | superseded`.
  3. **Sequence diagrams SD-1…SD-3** – check status codes (SD-1 uses 400; we add 415 for wrong type – record it).
  4. **Activity diagrams AD-1…AD-3** – each decision diamond → which test covers it.
  5. **State machines SM-1/SM-2** – SM-1 fully implemented (`refresh_status` + unit test); SM-2 `Uploaded/Validating`
     are transient (not stored) – record it.
  6. **Traceability table** – will become the matrix in Step 24.
  7. If you find a real mismatch that is a bug, fix it with a test and add a BUG-xx row (Step 28).
- **Done when:** every SDD figure has a row with ✅ or a written reason.

### Step 19 · Re-run the load test on your machine
- **Depends:** Step 12, Step 17
- **Do:**
  1. `createdb -U postgres ucpert_perf`;
     `DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/ucpert_perf uv run python performance/seed_perf_data.py 60`
  2. Start the API with the same `DATABASE_URL`: `uv run uvicorn app.main:app --port 8000 --workers 2`
     (No rate-limit change needed: only *failed* logins are limited, and the seeded users log in correctly.)
  3. Second terminal: `uv run locust -f performance/locustfile.py --host http://127.0.0.1:8000 --headless --csv performance/results/ucpert --csv-full-history --html performance/results/locust_report.html`
  4. `uv run python performance/plot_results.py performance/results/ucpert_stats_history.csv`
  5. Write down your machine (CPU, RAM, OS, PostgreSQL 19) – it goes into section 4.3, replacing the draft's "PostgreSQL 16" measurements (those were taken before the switch to 19).
- **Done when:** new `response_time_vs_users.png`, `timeline.png`, `step_summary.json` exist; p95 at 50 users < 200 ms.

### Step 20 · Investigate BUG-10 (login spike)
- **Do:**
  1. Look at `timeline.png`: are the p95 spikes still at each user ramp-up?
  2. Try one mitigation and measure again: lower `PASSWORD_HASH_ITERATIONS` is **not** acceptable (security).
     Acceptable: spread logins (`spawn_rate` 2 instead of 10 in `StepLoad`) to show the spike is caused by
     simultaneous logins, and/or run with `--workers 4` if you have ≥4 cores.
  3. Update BUG-10 status/description with what you measured (Open with explanation, or Fixed).
- **Done when:** BUG-10 has a measured conclusion.

### Step 21 · Property-based tests with Hypothesis (conflict engine)
- **Branch:** `feature/backend-extra-tests`
- **Do:**
  1. `uv add --dev hypothesis`.
  2. `tests/unit/test_conflict_engine_properties.py` with strategies for `Slot` (day from DAYS, start 0–1380,
     length 10–240 minutes) and properties:
     - overlap is symmetric;
     - a slot always overlaps itself;
     - back-to-back slots (`a.end == b.start`) never overlap;
     - slots on different days never overlap;
     - `detect_conflicts` result has no duplicate pairs and every reported interval lies inside both slots;
     - every alternative returned by `find_alternatives` fits the rest of the plan.
  3. Mark them `@pytest.mark.unit`; keep `max_examples` default (100).
- **Done when:** ≥5 property tests pass; mention "thousands of generated schedules" in section 4.1.

### Step 22 · API fuzzing with Schemathesis
- **Do:**
  1. `uv add --dev schemathesis`.
  2. Run the API locally (SQLite), log in, copy a token.
  3. `uv run schemathesis run http://localhost:8000/openapi.json -H "Authorization: Bearer <token>" --checks all`
     (check the current CLI flags with `uv run schemathesis run --help`).
  4. Every **500** it finds is a real bug: reproduce with a normal pytest test, fix, add BUG-xx.
     4xx findings caused by the schema (e.g. undocumented 409) → add `responses=` to the route decorators.
  5. Save the final summary output to `docs/d4_evidence/schemathesis.log` + screenshot.
- **Done when:** the final run reports no server errors.

### Step 23 · Dependency, licence and security scan (D1 Responsible-AI promise)
- **Do:**
  1. Run the tools without adding them to the project, using `uvx` (comes with uv):
  2. `uv export --no-dev --format requirements-txt > /tmp/req.txt` then `uvx pip-audit -r /tmp/req.txt` –
     no known vulnerabilities (or `uv lock --upgrade-package <name>`).
  3. `uv run --with pip-licenses pip-licenses --from=mixed --format=markdown > ../docs/d4_evidence/licenses.md` –
     check no GPL in runtime deps.
  4. `uvx bandit -r app -ll` – no medium/high findings.
  5. Screenshot all three.
- **Done when:** three clean outputs saved.

### Step 24 · Requirements traceability matrix
- **Do:** `uv run python scripts/make_traceability.py` (from `backend/`) writes `docs/d4_evidence/traceability_matrix.md`:
  every FR and NFR of the SRS → user story → TC ids → automated tests (count + examples) → other evidence → status
  (Pass / Pass (evidence) / Process / Planned (frontend) / Out of scope). The requirement → test-pattern table lives in
  the script; it matches the patterns against the tests pytest really collects and **fails if a pattern matches
  nothing**, so the matrix can never cite a test that doesn't exist. Re-run it after merging new tests.
- **Done when:** the script succeeds and every SRS requirement has a row.

### Step 25 · (Optional) one Gherkin showcase feature
- **Do:** `uv add --dev pytest-bdd`; `tests/features/schedule_conflicts.feature` with 4–6 scenarios copied from SRS
  US-11…US-13 acceptance criteria (Given/When/Then); step definitions in `tests/bdd/test_schedule_conflicts.py`
  reusing the `api`/`student` fixtures. Keep all existing pytest tests.
- **Done when:** scenarios pass inside `uv run pytest`; skip entirely if short on time.

### Step 26 · Write report sections 1 and 2.1–2.3
- **File:** `docs/d4_report/report.html`
- **Do:** rewrite in your own words, updating facts that changed: tools (Ruff, Hypothesis, Schemathesis, pip-audit),
  Excel as "beyond SRS", rate limiting, 7 unit-tested components, CI with Lint step, branch protection.
  Leave section 2.4 to Frontend A.
- **Done when:** sections read correctly and every number matches the latest logs.

### Step 27 · Update sections 4.1–4.3 and 5.2
- **Do:**
  1. 4.1: add the Sharing Service and the rate limiter as components; add the Hypothesis property tests; update counts
     from `uv run pytest --collect-only -q`.
  2. 4.2: add `GET /plans`, `.xlsx` upload, 429 login rows.
  3. 4.3 / 5.2: replace numbers and charts with your Step 19/Step 20 run; state your machine specs.
- **Done when:** no number in the report comes from the old run.

### Step 28 · Update the defect report (backend entries)
- **Do:** keep BUG-01…BUG-10; update BUG-10; add every new bug found in Step 6…Step 24 as BUG-xx with severity and
  status (frontend bugs start where Frontend B continues numbering – agree ranges: backend BUG-01…19,
  frontend BUG-30+). Each fixed bug needs a regression test named `test_bugNN_...`.
- **Done when:** defect table complete and consistent with tests.

### Step 29 · Fresh test logs and screenshots
- **Do:**
  1. `uv run pytest tests/unit -v`, `uv run pytest tests/integration -v`, and the PostgreSQL coverage run;
     screenshot each terminal (real screenshots from your machine).
  2. Collect: unit, API, coverage, Ruff, CI run, PR checks, branch protection, Locust summary, charts,
     Schemathesis, pip-audit/bandit → into `docs/d4_evidence/`.
  3. Open a PR with the evidence + your report edits.
- **Done when:** PR merged into `dev`.

### Step 30 · Review teammates' PRs
- **Do:** for each frontend PR: run it locally against your backend, check API usage matches API_CONTRACT.md,
  check tests run, approve or request changes with concrete comments.
- **Done when:** no frontend PR waits more than ~2 hours for your review.

### Step 31 · Final full run on `dev`
- **Do:** `git checkout dev && git pull`; backend: `uv sync`, Ruff + full tests on SQLite and PostgreSQL; frontend:
  `npm ci && npm run lint && npm run test`; click through the whole app once (login → upload → planner).
- **Done when:** everything green; any failure is fixed via PR before continuing.

### Step 32 · Merge `dev` → `main` and tag
- **Do:**
  1. PR `dev` → `main`, title `Release D4`, 1 approval, merge (merge commit, not squash).
  2. `git checkout main && git pull && git tag -a v0.1.0 -m "Assignment 4 submission" && git push origin v0.1.0`.
  3. Share the release URL `https://github.com/ayldzli/UCPERT/releases/tag/v0.1.0` with the team.
- **Done when:** tag visible on GitHub.

