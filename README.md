# University Course Planner and Elective Recommendation Tool (UCPERT)
This project is a web-based application developed to simplify university students' course registration processes, automate graduation audits, and intelligently recommend elective courses.

## Feature Goals
- **Smart Schedule Builder:** Plan conflict-free course schedules.
- **Prerequisite Tracking:** Automatic validation of mandatory prerequisite courses.
- **Elective Recommendation Engine:** Suggests the most suitable elective courses based on students.
- **Graduation Audit** *(planned for a later release – not part of the first release)*: visual tracking of completed and remaining courses.

## Technology Goals
- **Frontend:** Next.js, Tailwind CSS
- **Backend:** Python, FastAPI
- **Database:** PostgreSQL

## Run it locally
You need [uv](https://docs.astral.sh/uv/) (Python), Node.js 22 LTS and PostgreSQL 19. Without PostgreSQL the backend
falls back to SQLite, or use Docker: `docker compose up -d --build` starts PostgreSQL and the backend
(see [`docs/walkthroughs/DOCKER.md`](docs/walkthroughs/DOCKER.md)).

```bash
# terminal 1 – backend on http://localhost:8000 (API docs at /docs)
cd backend
uv sync
cp .env.example .env            # set DATABASE_URL (create the database first: createdb -U postgres ucpert_db)
uv run uvicorn app.main:app --reload

# terminal 2 – frontend on http://localhost:3000
cd frontend
npm ci
cp .env.example .env.local
npm run dev
```

Optional demo data (3 students, each with a plan that has a time conflict; password `LoadTest123!`):
`cd backend && uv run python performance/seed_perf_data.py 3`, then log in as `student000@std.yildiz.edu.tr`.
Only fake data – never real student data.

Optional shared department curricula (students pick one on the Curriculum page instead of uploading a file):
`cd backend && uv run python scripts/load_catalogs.py` loads the made-up sample and YTU Bilgisayar Mühendisliği
2026-2027 Bahar (real public course list, made-up times – see
[`docs/walkthroughs/department_catalog_notes.md`](docs/walkthroughs/department_catalog_notes.md)).

Tests: `cd backend && uv run pytest` · `cd frontend && npm run test` (browser tests: `npm run e2e`, see
[`frontend/e2e/README.md`](frontend/e2e/README.md)). Details: [`backend/README.md`](backend/README.md),
[`frontend/README.md`](frontend/README.md).

## Project Structure
- `/frontend` - User interface code (Next.js)
- `/backend` - API and business logic (FastAPI, PostgreSQL)
- `/docs` - Project plans and reports: D1–D4 PDFs, the UI design (`design_idea.pdf`), D4 evidence
  (`d4_evidence/`) and the team's task plan (`walkthroughs/`, start with its README)

## Team Members
@yusufabdblr  
@egeerdgrl  
@ayldzli  
