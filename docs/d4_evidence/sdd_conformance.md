# SDD conformance – implementation vs. design (D3)

How the first-release backend matches `docs/UCPERT_D3_SDD.pdf`. ✅ = implemented as designed ·
◐ = implemented differently on purpose (reason given) · ⏳ = later / outside the backend.
Backend Step 13 covers **Fig. 1 (architecture)**; Step 18 adds use cases, class, sequence, activity and state diagrams.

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
| **Conflict Engine** – overlap check < 200 ms, alternatives | `services/conflict_engine.py` | ✅ | Pure functions; p95 56 ms at 50 users in the load test |
| **Prerequisites & Electives** – rule checks, suggestions | `services/prerequisite_validator.py`, `services/elective_recommender.py` | ✅ | Turkish letter-grade scale; suggestions carry reasons and section ids |
| **Sharing Service** | `services/sharing_service.py`, `routers/sharing.py` | ✅ | Moved out of the router into its own service in PR #5 |
| **Data** – PostgreSQL (users, courses, plans) | `app/models.py`, `app/database.py` | ✅ | SQLite fallback for local development and fast tests; full suite also runs on PostgreSQL 16 in CI |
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
