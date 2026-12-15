# UCPERT backend (FastAPI)

Dependencies are managed with **[uv](https://docs.astral.sh/uv/)**: `pyproject.toml` lists them, `uv.lock` pins the
exact versions everyone (and CI) uses, and `.python-version` says which Python to use (uv downloads it if needed).
There is no virtual environment to activate – prefix commands with `uv run`.

## Setup (once)
1. Install uv:
   - Windows (PowerShell): `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`
     (or `winget install --id astral-sh.uv -e`)
   - macOS / Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`
   - Close and reopen the terminal, then check `uv --version`.
2. Install everything:
   ```bash
   cd backend
   uv sync          # creates .venv with the right Python and the exact locked versions
   ```

## Settings (`.env`)
Copy `.env.example` to `.env` in this folder and fill in your own values (e.g. your PostgreSQL password in
`DATABASE_URL` and `TEST_DATABASE_URL`). `.env` is git-ignored and read automatically by the API, the tests and the
scripts. A variable set in the shell (`$env:X=...` / `export X=...`) wins over the file.
Special characters in the password must be URL-encoded in the URL (`@` → `%40`, `#` → `%23`, `:` → `%3A`).

## Docker (optional)
`docker compose up -d --build` in the repo root starts PostgreSQL 19 (on `localhost:5433`) and this API (on port 8000)
together – step-by-step guide incl. installing Docker Desktop: `docs/walkthroughs/DOCKER.md`.

## Run the API
```bash
# Uses DATABASE_URL from .env (or the shell); without it, a local SQLite file ucpert_dev.db
uv run uvicorn app.main:app --reload
```
Interactive API docs: http://localhost:8000/docs

## Tests (Assignment 4)
```bash
uv run pytest                                      # all tests (unit + API), in-memory SQLite or TEST_DATABASE_URL
uv run pytest -m unit                              # unit tests only
uv run pytest -m integration                       # API tests only
uv run pytest -v                                   # one line per test
uv run pytest --cov=app --cov-report=term-missing  # with coverage
# On PostgreSQL (empty database ucpert_test must exist):
#   PowerShell:   $env:TEST_DATABASE_URL="postgresql+psycopg://postgres:PASSWORD@localhost:5432/ucpert_test"; uv run pytest
#   macOS/Linux:  TEST_DATABASE_URL=postgresql+psycopg://postgres:PASSWORD@localhost:5432/ucpert_test uv run pytest
```

## Curriculum file formats
Uploads accept **JSON**, **PDF** and **Excel (.xlsx)**. Templates: `docs/curriculum_template.json` and
`docs/curriculum_template.xlsx`. The Excel layout (first sheet, one row per section under a header row starting
with `Code`): `Code | Title | Credits | Type | Prerequisites | Section | Meetings | Seats | Instructor (optional)`,
optional `Program | <name>` row above the header and an optional `Completed` sheet (`Code | Grade`). Errors name
the row and column (e.g. `Row 7, Meetings`). Full details in `app/services/curriculum_parser.py`.

The Excel template is **generated** from the JSON one – after changing `curriculum_template.json` run
`uv run python scripts/make_excel_template.py` (it also copies both templates to `frontend/public/templates/`, the upload
page's download links); a unit test fails if any copy drifts apart.
Optional in JSON files only: `"credit_limits": {"min": 12, "max": 24}` – the term's credit range; the planner warns
when a plan is outside it (server defaults: `TERM_MIN_CREDITS` / `TERM_MAX_CREDITS`, 0 = none).

## Plans and password (beyond the SRS)
`PATCH /plans/{id}` renames a plan, `DELETE /plans/{id}` deletes it with its courses and share links.
`POST /auth/password` changes the password after checking the current one and logs out every other session
(wrong current passwords count towards the login rate limit). `GET /health/ready` also checks the database
(503 when it is unreachable) – use it for Docker or monitoring; `/health` only says the process is up.

## Calendar export (beyond the SRS)
`GET /plans/{id}/calendar.ics?start=2026-09-21&weeks=14` returns the plan as an `.ics` file: one weekly repeating
event per class meeting in Europe/Istanbul time, stable event ids (importing again updates instead of duplicating),
conflict warnings in the event description. Tested by parsing the output with the `icalendar` library (dev only).

## Account deletion
`DELETE /auth/me` with `{"password": "..."}` deletes the logged-in account and everything it owns (curricula,
plans, share links, sessions) in one transaction. Wrong passwords answer 403 and count towards the login rate limit.

## Advisor accounts
Registering with `"role": "advisor"` needs `"advisor_code"` equal to the server setting `ADVISOR_REGISTRATION_CODE`.
It is empty by default, which closes advisor self-registration. Create advisors (for a demo, or as the department)
with `uv run python scripts/create_advisor.py hoca@yildiz.edu.tr "Dr. Ayse Aydin"` – it asks for the password at a
hidden prompt. Advisors see the plans shared with them at `GET /shared`.

## Admin accounts and endpoints (beyond the SRS)
Admins are created only on the server: `uv run python scripts/create_admin.py admin@yildiz.edu.tr "UCPERT Admin"`
(Docker: `docker compose exec -it backend uv run --no-sync python scripts/create_admin.py ...`). The public register
endpoint never accepts `"role": "admin"`. `/admin/*` offers statistics, user search, creating students/advisors,
deleting accounts with their data, forcing a logout and an audit log of every admin change (see API_CONTRACT.md).
Safety rules: no creating admins through the API, no deleting/logging out yourself or other admins there.

## Server log
The API writes a log with Python's standard `logging` (logger names `ucpert.*`):
- **one line per request**: `GET /plans/1 -> 200 12 ms user=3` – path only (search text in the query is never
  logged), the user by id; 5xx lines are ERROR.
- **events**: account created, login ok / failed / blocked, logout, account deleted, uploads accepted / rejected,
  plan shared / revoked / reviewed, admin actions, 503s (with the database error), unexpected errors (full trace).
- **request id** on every line and in the `X-Request-ID` response header (a safe incoming `X-Request-ID` is kept).
  An unexpected error answers `500 {"error": "...", "request_id": "..."}`, so a user's report can be found in the log.
- **privacy**: no passwords, tokens or file contents; users by id; emails only as a pseudonym (`acct-…`, the same
  for the same address, so repeated failed logins can be linked); IP addresses only on login events. A redaction
  filter masks anything that still looks like a bearer token or password.

Settings (shell or `.env`): `LOG_LEVEL` (default `INFO`; `DEBUG`, `WARNING`, `ERROR`), `LOG_FILE` (e.g.
`logs/ucpert.log`; empty = console only), `LOG_BACKUP_DAYS` (default 14 – files rotate at midnight UTC and older ones
are deleted). `logs/` is git-ignored. Uvicorn still prints its own access line too; add `--no-access-log` to keep
only ours.

## Database connection pool
Per server process: `DB_POOL_SIZE` (default 20) + `DB_MAX_OVERFLOW` (20) PostgreSQL connections; a request that
cannot get one within `DB_POOL_TIMEOUT` seconds (10) gets `503 "The server is busy right now…"` with `Retry-After: 2`
instead of hanging. Requests never hold a connection while waiting for a thread (BUG-27, see
`docs/d4_evidence/bug27_pool_check.log`; check it yourself with `performance/pool_check.py`). Keep
workers × (pool + overflow) below PostgreSQL's `max_connections` (100 by default).

## Login rate limiting
After `LOGIN_RATE_LIMIT` (default 5) failed logins for the same email from the same IP within `LOGIN_RATE_WINDOW`
(default 60 s), `POST /auth/login` answers **429** with a `Retry-After` header until the oldest failure is a minute old.
Only failures count, and the key includes the email, so students sharing a campus IP don't block each other.
The counter lives in memory **per worker process**: with several workers or servers each keeps its own count
(a shared store such as Redis would be needed for a strict global limit) – acceptable for this release.

## Adding or removing a dependency
```bash
uv add openpyxl            # runtime dependency
uv add --dev hypothesis    # test/dev-only dependency
uv remove some-package
```
This updates both `pyproject.toml` and `uv.lock` – **commit both files**. Never edit `uv.lock` by hand.
After pulling someone else's change to `uv.lock`, run `uv sync`.

## Load test (Locust)
```bash
# PowerShell: $env:DATABASE_URL="postgresql+psycopg://postgres:PASSWORD@localhost:5432/ucpert_perf"
export DATABASE_URL=postgresql+psycopg://postgres:PASSWORD@localhost:5432/ucpert_perf
uv run python performance/seed_perf_data.py 60    # 60 students, each with a 6-course plan
uv run uvicorn app.main:app --port 8000 --workers 2
# in a second terminal (same backend folder):
uv run locust -f performance/locustfile.py --host http://127.0.0.1:8000 --headless \
       --csv performance/results/ucpert --csv-full-history --html performance/results/locust_report.html
uv run python performance/plot_results.py performance/results/ucpert_stats_history.csv
```

## Layout
```
pyproject.toml       dependencies (+ tool settings)      uv.lock   exact pinned versions
.python-version      Python version for uv               pytest.ini, .coveragerc
app/
  main.py            FastAPI app, error handlers
  models.py          SQLAlchemy models (SDD CD-1..CD-3)
  routers/           auth, curriculum, courses, plans, recommendations, sharing
  services/          business logic: conflict_engine, prerequisite_validator,
                     elective_recommender, curriculum_parser, auth_service, ...
tests/
  unit/              component tests, dependencies mocked
  integration/       API tests through TestClient + test database
  fixtures/          sample_curriculum.json
performance/         locustfile.py, seed script, plotting script, results/
scripts/             create_advisor.py, make_excel_template.py, make_traceability.py
.env.example         settings template – copy to .env (git-ignored)
```

The curriculum JSON format is documented in `app/services/curriculum_parser.py`; a complete example is
`docs/curriculum_template.json`.
