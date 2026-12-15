# Code review notes – Frontend A (15 Dec 2026)

**For:** frontend developer A (setup, auth, upload, catalogue) and their AI agent.
**How to use:** paste the prompt at the bottom into your agent, or work through the list yourself.
Nothing is cut from `FRONTEND_A.md` – every step still applies. This file only says what the review found and what to
do first.

## Where you are
PR #4 (merged) gave us the first pages: `/`, `/login`, `/register`, `/upload`, `/courses` and `CourseCard`. They build,
the type check passes, `npm audit` is clean and nothing scrolls sideways at 393 px – a good start.
Still to do: Steps 5–14 (structure, Prettier, `.env`, types, `api.ts`, auth, header, Vitest, Playwright, **frontend CI**)
and Steps 15–34 (connect the pages to the API, design passes, tests, E2E, accessibility, report 2.4 + 4.4a).
Frontend B is waiting for your Step 14 merge (setup + `api.ts` + CI), so please do Steps 5–14 first.

## Problems found in the current code
| # | Problem | Fix (walkthrough step) |
|---|---|---|
| FE1 | `npm run lint` fails with 5 errors: 4 × `<a href="/">` for internal links (use `Link` from `next/link`), 1 × unescaped `'` in "Don't have an account?" (`&apos;`). Nothing caught it because there is no frontend CI yet. | Fix now; Step 14 adds the CI job so it cannot happen again |
| FE2 | **Dark mode hides text.** `globals.css` turns text near-white when the phone is in dark mode, but the pages keep white cards – labels, typed text and headings become invisible (screenshot in the review). | Delete the `@media (prefers-color-scheme: dark)` block (the design is light-only) – Step 5 |
| FE3 | Pages look like a marketing site (big hero, large type), not like `docs/design_idea.pdf` (compact portal: header card with tabs, "Build your semester" card, day cards, small type, navy accents). | Step 5 design tokens, Step 11 header, Steps 21 + 26 design passes |
| FE4 | Cards use `border` without a colour – in Tailwind 4 that is the text colour, so borders look black. | `border-slate-200` (or the design token) – Step 5 |
| FE5 | `/courses` shows 6 hard-coded courses with `department` and `semester`, which the API does not have. The API course is `code, title, credits, is_elective, category, prerequisites, sections[]`. `Course` is also declared twice. | Step 8 `src/lib/types.ts` from `API_CONTRACT.md`; Steps 23–25 load `GET /courses` |
| FE6 | Login, register and upload only print "will be connected later". | Steps 9–10, 15–20 |
| FE7 | Upload page says "PDF and JSON" and `accept` has no Excel – the backend also takes `.xlsx`. | Step 19: `accept=".json,.pdf,.xlsx"` + text "JSON, PDF or Excel (.xlsx)" |
| FE8 | `layout.tsx` still says "Create Next App"; the Geist font is downloaded from Google during `next build`, so the build fails offline / behind some networks. | Step 5: real title + description; use `next/font/local` or a system font stack |
| FE9 | No tests and no frontend CI yet – report sections 2.4 and 4.4a and TC-32 depend on them. | Steps 12–14, 27, 29–32 |

## API changes since PR #4 (already in `API_CONTRACT.md`)
- **Register as advisor** now needs `"advisor_code"` (403 with `details[0].field == "advisor_code"` otherwise).
  Step 16 now shows an "Advisor code" input when "Academic advisor" is chosen; advisors go to `/advisor` after signup.
- Validation errors say `"Some fields are missing or invalid."` with one `details` entry per field – show the field
  messages under the inputs (`fieldErrors`).
- The "no curriculum" 404 now says "Upload a JSON, PDF or Excel (.xlsx) curriculum first."
- **New: delete account** – `DELETE /auth/me` with `{ "password": "…" }` (see API_CONTRACT). Step 18 now also has a
  "Delete account" item in the user menu with a confirmation dialog.
- **New: admin role and `/admin/*` endpoints** (backend only). Nothing to build now – the admin page is listed at the
  end of FRONTEND_A.md as a later step. Just let `RequireAuth`'s `role` prop also accept `"admin"`.
- New endpoints for Frontend B's sharing step: `GET /plans/{id}/shares` and `GET /shared` – please add
  `listShares(planId)` and `sharedWithMe()` to `src/lib/api.ts` (and their types) in Step 9, so B can use them.
- `frontend/.gitignore` now keeps `.env.example` (Step 7 commits it); `frontend/README.md` was rewritten.

## Prompt for your agent
```
You are helping Frontend developer A of the UCPERT project (repo ayldzli/UCPERT, folder frontend/).
Read, in this order: CLAUDE.md, docs/walkthroughs/README.md (rules + design rules), docs/walkthroughs/FRONTEND_A.md,
docs/walkthroughs/REVIEW_FRONTEND_A.md, docs/walkthroughs/API_CONTRACT.md, and look at docs/design_idea.pdf.
Also read frontend/AGENTS.md: this Next.js version differs from your training data – check node_modules/next/dist/docs/.

Work through FRONTEND_A.md from Step 5 to Step 34 without skipping or shrinking any step. While doing the matching
step, also fix review items FE1–FE9 from REVIEW_FRONTEND_A.md. Do Steps 5–14 first and open that PR early, because
Frontend B builds on it.

Rules: one step at a time; after each step run its "Done when" check and show me the result before moving on.
Mobile-first at 393 px, matching design_idea.pdf. All API calls only through src/lib/api.ts, shapes exactly as in
API_CONTRACT.md. Never push to dev or main – a feature branch and a PR into dev. Commit as me, not as an AI.
Before every commit: npm run lint && npm run format:check && npm run typecheck && npm run test.
No secrets, no real student data, no .env.local in git.
```
