# UCPERT – notes for Claude Code

UCPERT (University Course Planner) is a 3-person student project for YZM2021 Principles of Software Engineering.
Web app: students upload their curriculum (JSON/PDF/Excel), build a weekly course plan, get time-conflict detection with
alternative sections, prerequisite warnings and rule-based elective suggestions, and can share a plan with an advisor.

## Where things are
- `backend/` – FastAPI + SQLAlchemy + PostgreSQL (SQLite fallback). Run/test instructions: `backend/README.md`.
- `frontend/` – Next.js (App Router, TypeScript, Tailwind): login/register (+ forgot password, email verification),
  upload, course catalogue, planner, advisor inbox, admin pages. Still open: the prerequisite and elective panels on
  the planner (Frontend B Steps 23–24).
- `docs/` – D1 SDP, D2 SRS, D3 SDD (`UCPERT_D*_*.pdf`), UI design `design_idea.pdf`, D4 report draft and evidence.
- **`docs/walkthroughs/`** – the current task plan. Start with `docs/walkthroughs/README.md`.

## How to work in this repo
1. Ask the human which walkthrough they own (`BACKEND.md`, `FRONTEND_A.md` or `FRONTEND_B.md`) and which step
   they are on. Do **one step at a time**, check its "Done when", show the result, and wait before the next step.
2. Follow the rules in `docs/walkthroughs/README.md` (stay in your area, one branch + PR per change into `dev`,
   never push to `dev`/`main` directly, commit as the human, no secrets or real student data).
3. The API contract in `docs/walkthroughs/API_CONTRACT.md` is fixed – frontend code must match it; backend changes
   to it go through the backend owner and must update that file.
4. Frontend must look like `docs/design_idea.pdf` and is **mobile-first** (see "Design rules" in the walkthrough README).

## Checks before every commit
- Backend (`backend/`): `uv run ruff check . && uv run ruff format --check . && uv run pytest`
  (Python deps are managed with uv: `uv sync`, `uv add`, `uv run`; never `pip install`; commit `uv.lock`.)
- Frontend (`frontend/`): `npm run lint && npm run format:check && npm run typecheck && npm run test && npm run build`
  (CI runs the production build too – it catches Next.js errors the dev server does not, e.g. `useParams` outside
  `<Suspense>`.)
