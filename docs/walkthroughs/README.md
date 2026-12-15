# UCPERT – D4 Team Walkthrough (start here)

This folder splits the remaining Assignment 4 (Test Plan & Implementation) work between three people.
Each person follows **one** walkthrough, Step 1, Step 2, … in order.

| Person | Walkthrough | Owns |
|---|---|---|
| Backend developer | [BACKEND.md](BACKEND.md) | FastAPI backend, its unit/API tests, Ruff, CI, load test, release tag, report sections 1, 2.1–2.3, 4.1–4.3, 5.2 |
| Frontend developer A | [FRONTEND_A.md](FRONTEND_A.md) | Next.js project setup, shared API client, ESLint/Prettier, frontend CI, login/register, curriculum upload, course catalogue + their tests, report 2.4 + 4.4a |
| Frontend developer B | [FRONTEND_B.md](FRONTEND_B.md) | Weekly planner: timetable, conflicts, alternatives, prerequisites, electives (+ advisor view stretch) + their tests, report 4.4b |

**Code review of 15 Dec 2026:** frontend developers, read [REVIEW_FRONTEND_A.md](REVIEW_FRONTEND_A.md) / [REVIEW_FRONTEND_B.md](REVIEW_FRONTEND_B.md) first – findings, API changes and a ready-to-paste prompt for your agent.

Optional for everyone: **[DOCKER.md](DOCKER.md)** – PostgreSQL 19 + backend with one command (`docker compose up -d --build`).

Shared reference for everyone: **[API_CONTRACT.md](API_CONTRACT.md)** – every endpoint, request and real response.

Related documents: `docs/UCPERT_D1_SDP.pdf` (plan), `docs/UCPERT_D2_SRS.pdf` (requirements), `docs/UCPERT_D3_SDD.pdf`
(design), **`docs/design_idea.pdf` (UI design – the frontend must look like it)**, `docs/UCPERT_D4_TPI.pdf` (current report draft),
`backend/README.md` (how to run the backend), `docs/d4_report/report.html` (editable report source – each person edits only their own sections).

---

## How to read a step

Every step has the same shape:

```
### Step N · Title         ← do steps in order; references to other people say e.g. "Frontend B Step 13"
- Branch:    which git branch the work goes on
- Depends:   steps (yours or someone else's) that must be done first
- Do:        numbered actions
- Done when: checkable condition – do not move on until it is true
```

---

## Who waits for whom

These are the only places where one person's step needs another person's step first. Do the "from" steps as early
as possible.

| Needed first | Unblocks | What it is |
|---|---|---|
| Backend Step 4 + 5 | Frontend A Step 4, Frontend B Step 9 | Backend merged into `dev`, branch protection on |
| Frontend A Step 14 | Frontend B Step 9 | Next.js project, design tokens, AppHeader + shared UI pieces, `lib/api.ts`, `lib/types.ts`, `lib/format.ts`, test setup and frontend CI merged |
| Backend Step 6 | Frontend B Step 13 | `GET /plans` (list my plans) |
| Backend Step 8 | Frontend B Step 24 | Elective suggestions include `fitting_section_ids` |
| Backend Step 16 | Frontend A Step 19 | `.xlsx` upload + template available |

Frontend B Steps 4–8 need nothing from anyone, so B can do them while A sets up the project.

---

## Design rules (frontend)

The UI design is **`docs/design_idea.pdf`**: one phone screen, 393 px wide. Both frontend walkthroughs follow it.

1. **Look like the design.** Same structure (stacked white cards on a light grey-blue background), same wording
   ("Build your semester", "Weekly schedule", "Find courses", "Resolve a time conflict"), same colours, rounded cards,
   pill tabs and buttons, 12-hour times ("10:30–11:45 AM"), day abbreviations ("Tu Th", "M W F").
2. **Mobile-first.** Write styles for a 390 px phone first (Tailwind classes without a prefix), then add `md:` (768 px)
   and `lg:` (1024 px) for bigger screens. Check every page at 390 px **before** checking desktop.
   On desktop the same cards are rearranged (e.g. day cards in 5 columns, side column on the right) – not redesigned.
3. **One set of tokens.** Colours, radius, spacing and font are defined once by Frontend A (Step 5) and used by both.
   No hard-coded hex colours in components.
4. **Conflicts are never colour-only.** Red always comes with a ⚠ icon and the word "Conflict" (accessibility).
5. **Leave out what UCPERT doesn't have.** The design shows Overview / Degree progress / Registration tabs and
   drag-and-drop ("Drag a course"); these are not in the SRS scope – don't build them.

---

## Branch flow (GitFlow, from the SDP)

```
main      ← submitted versions only (one merge per assignment, tagged e.g. v0.4-d4)
  └─ dev  ← shared integration branch – every PR targets dev
       ├─ feature/backend-d4-tests      feature/backend-plans-list   feature/backend-excel-upload ...
       ├─ feature/frontend-setup        feature/frontend-auth        feature/frontend-courses
       └─ feature/frontend-planner      feature/frontend-electives
```

Every change: `git checkout dev && git pull` → `git checkout -b feature/<name>` → small commits → push →
PR into `dev` → CI green + **1 teammate approval** → squash-merge → delete branch.

---

## Rules for everyone (humans and AI coding agents)

**Coding agents: read this section fully before running any command.**

1. **Stay in your lane.** Backend steps touch only `backend/`, `.github/workflows/backend-tests.yml` and `docs/`.
   Frontend steps touch only `frontend/`, `.github/workflows/frontend-tests.yml` and `docs/`.
   Never edit another person's area. If you need a change there, write it down and tell that person.
2. **The API contract is fixed.** Frontend code must match [API_CONTRACT.md](API_CONTRACT.md) exactly
   (field names, status codes, error shape). If something is missing, ask the backend owner — do not work around it
   by guessing fields.
3. **One step at a time, in order.** Finish a step's "Done when" before starting the next. Do not skip ahead.
4. **Commit as the human team member.** Use the person's own git identity (`git config user.name` / `user.email`).
   Commit history is part of how individual work is graded. Small commits, clear messages
   (`feat(planner): highlight conflicting blocks`, `test(api): add 409 conflict case`).
5. **Never push to `dev` or `main` directly.** Always a PR.
6. **Before every push:** run your lint and tests locally (backend: `uv run ruff check . && uv run pytest`;
   frontend: `npm run lint && npm run test`). Do not push red.
7. **No secrets, no real student data.** No passwords, tokens or `.env` files in git. Use only the sample curriculum
   (`docs/curriculum_template.json`) and fake users. Do not paste real student data into AI tools (D1 Responsible-AI plan).
8. **Review what the agent wrote.** D1 says all AI-generated code is reviewed and tested by a team member. Each person
   must be able to explain their own code in a demo.
9. **Do not add new libraries** beyond those named in your walkthrough without telling the team.
   (Icons: use `lucide-react` for the ⚠, →, ⌄, + and search icons the design shows.)
10. **Python tooling is uv.** Never `pip install` into the backend: use `uv sync` to install, `uv run …` to run,
    `uv add` / `uv add --dev` to add a dependency, and commit `pyproject.toml` + `uv.lock` together.
    Windows users: run commands in PowerShell or Git Bash; with `uv run` nothing needs activating.

---

## Shared definitions

- **Backend URL (local):** `http://localhost:8000` – API docs at `http://localhost:8000/docs`
- **Frontend URL (local):** `http://localhost:3000` – the backend already allows this origin (CORS).
- **Sample data:** `docs/curriculum_template.json` (12 courses; MATH221 and PSY101-01 clash on Tue/Thu 10:30–11:00 –
  the conflict from the design mock-up).
- **Demo users:** register any `@std.yildiz.edu.tr` email with a password of 8+ characters, or run the seed script
  (see API_CONTRACT.md → "Quick demo data").
