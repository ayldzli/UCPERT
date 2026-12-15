# Code review notes – Frontend B (15 Dec 2026)

**For:** frontend developer B (weekly planner, conflicts, prerequisites, electives, advisor view) and their AI agent.
**How to use:** paste the prompt at the bottom into your agent, or work through the list yourself.
Nothing is cut from `FRONTEND_B.md` – every step, including Step 29 (share with advisor + advisor view), still applies.

## Where you are
The planner has not been started yet: there is no `/planner` page, no `src/lib/timetable.ts`, no planner components
and no tests. That is the core of UCPERT and the whole of `docs/design_idea.pdf`, so it is the biggest open item of
the project.

**Start now with Steps 1–8** – they do **not** need Frontend A's setup (pure TypeScript logic, mock data from the real
API, component designs). Step 9 onwards needs Frontend A's Step 14 merge (project setup, `api.ts`, CI); A has been
asked to do Steps 5–14 first.

## Update (15 Dec 2026, afternoon)
The planner core (Steps 4–22) is done in **PR #23**. Start with Steps 1–3 (setup), read PR #23's code, then continue
at **Step 23** (PrerequisitePanel). The prompt below still applies – just tell your agent to start at Step 23.

## Things to know from the review
| # | Point | Where it matters |
|---|---|---|
| B-1 | The backend works and is fully tested (381 tests on 15 Dec 2026): run it and save **real** responses as your mock fixtures, so mocks and API cannot drift. Demo data: `cd backend && uv run python performance/seed_perf_data.py 3` (student000 has plan 1 with a MATH221/PSY101 conflict, password `LoadTest123!`). | Steps 3, 5 |
| B-2 | ✅ Done (Frontend A rebuilt the pages, PR #24). ~~The current pages from PR #4 do not follow the design yet (see `REVIEW_FRONTEND_A.md`). Do not copy their look – build your cards from `design_idea.pdf`.~~ | Steps 4, 7, 11 |
| B-3 | ✅ Done (removed by Frontend A). ~~Dark-mode text bug in `globals.css` (A removes it in their Step 5). Until then test the planner with the phone/browser in light mode.~~ | Steps 7, 11 |
| B-4 | Conflicts must be red **and** carry "⚠ Conflict" text/icon (not colour alone) – checked by TC-31 and the accessibility test. | Steps 7, 11, 18, 28 |

## API changes you should use (already in `API_CONTRACT.md`)
- `GET /plans/{id}` and `GET /plans` now include **`advisor_comment`** (the advisor's review, `null` until reviewed) –
  show it in the plan header card when the status is "Reviewed" (Steps 14, 29).
- **Outdated plans:** after the student uploads a new curriculum, `GET /plans/{id}` returns `outdated_section_ids`
  (+ `outdated: true` on those blocks and a `message`); `GET /plans` has `outdated: true`. Show the message in a
  banner, mark those blocks "Outdated" with a Remove button. Alternatives for such a section answer **409** (Step 20).
- **Sharing (Step 29):** `GET /plans/{id}/shares` lists the plan's active links (show them with "Stop sharing");
  `GET /shared` is the advisor's inbox (build `/advisor` with one card per shared plan, linking to `/advisor/<token>`).
- **Demo advisor:** advisors can no longer self-register without the department code. Create one with
  `cd backend && uv run python scripts/create_advisor.py hoca@yildiz.edu.tr "Dr. Aydin"`.
- Validation errors say `"Some fields are missing or invalid."` with one `details` entry per field.
- `api.ts` / `types.ts` belong to Frontend A: ask A to add `listShares(planId)` and `sharedWithMe()` (or agree that
  you add them in a small PR A reviews).

## Prompt for your agent
```
You are helping Frontend developer B of the UCPERT project (repo ayldzli/UCPERT, folder frontend/).
Read, in this order: CLAUDE.md, docs/walkthroughs/README.md (rules + design rules), docs/walkthroughs/FRONTEND_B.md,
docs/walkthroughs/REVIEW_FRONTEND_B.md, docs/walkthroughs/API_CONTRACT.md, and study docs/design_idea.pdf closely.
Also read frontend/AGENTS.md: this Next.js version differs from your training data – check node_modules/next/dist/docs/.

Do FRONTEND_B.md Steps 1–3 (setup), then read the planner code from PR #23 (Steps 4–22 are done) and continue
from Step 23 to Step 34 without skipping or shrinking any step, including Step 29 (share with advisor, advisor inbox
and advisor view). Use the new API fields and endpoints listed in
REVIEW_FRONTEND_B.md (advisor_comment, outdated_section_ids, GET /plans/{id}/shares, GET /shared).

Rules: one step at a time; after each step run its "Done when" check and show me the result before moving on.
Mobile-first at 393 px, matching design_idea.pdf; conflicts red AND marked with "⚠ Conflict" text. Use only
src/lib/api.ts and src/lib/types.ts for API calls (owned by Frontend A – ask before changing them); never edit
backend/. Never push to dev or main – branch feature/frontend-planner and PRs into dev. Commit as me, not as an AI.
Before every commit: npm run lint && npm run format:check && npm run typecheck && npm run test.
No secrets, no real student data.
```
