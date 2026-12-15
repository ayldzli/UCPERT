# Frontend B walkthrough – Steps 1–34

**Owner:** frontend developer B · **Area:** `frontend/src/app/planner/`, `frontend/src/app/advisor/`,
`frontend/src/components/planner/`, `frontend/src/lib/timetable.ts`, your tests, report section 4.4b.
**Read first:** [README.md](README.md) (rules, design rules, who waits for whom), [API_CONTRACT.md](API_CONTRACT.md),
and the design **`docs/design_idea.pdf`** – a 393 px wide phone screen. **The planner must look like it and is built
mobile-first.**

> **AI agent instructions:** do exactly one step at a time, in order. After each step run its "Done when" check,
> show the result to your human and wait for confirmation. Only edit the paths listed above plus `frontend/e2e/`
> files you create and `docs/`. Do **not** edit `src/lib/api.ts`, `src/lib/types.ts`, `auth-context.tsx` or
> AppHeader or the shared UI pieces (Frontend A owns them) – if you need a change there, ask A. Never edit `backend/`.
> Run `npm run lint && npm run test` before every commit.

> **Status (15 Dec 2026):** Steps 4–22 (planner core) were built in PR #23 – the `/planner` page with plan
> picker, schedule (Week | List), conflict banner, Find courses, add flow with the "Resolve a time conflict" sheet,
> switch section, course details + remove, error/loading/empty states, `src/lib/timetable.ts`, real API fixtures in
> `src/test/fixtures/planner/` and 33 tests. **Frontend B: do Steps 1–3 (your setup), read the code of PR #23, then
> continue at Step 23.** Step 25 (desktop) is partly done (two columns on `lg`, five day columns on `xl`) – check it.
> Step 26 already has component tests for the schedule, resolve card, find courses and the planner page – add the
> PrerequisitePanel / ElectivePanel tests.
>
> **Review fixes (PR after #31):** the planner now passes axe at 393 px (course-block contrast and accessible names,
> "Switch section to …" label), Export plan is a menu (print, or download the `.ics` calendar), phones get a
> "Find courses" jump link, and print hides buttons and menus. `e2e/a11y.spec.ts` and `e2e/mobile.spec.ts` now cover
> `/planner` with a conflict (`createConflictPlan` in `e2e/helpers.ts`). **Step 28:** still add the check with the
> Resolve sheet *open*. The advisor inbox (Step 29) is done – see Step 29.
>
> **Still open (15 Dec 2026, evening): Steps 23–24** – prerequisite warnings and elective suggestions have a finished
> backend and API but no panel on the planner yet, so two of the README's headline features are not visible.

**What you build:** the weekly planner – the core of UCPERT and the whole of `design_idea.pdf`. A student picks a plan,
adds course sections, sees them as **one card per day** (Monday … Friday), sees conflicts in red **with a ⚠ icon and the
word "Conflict"** (not colour alone), resolves them with the "Resolve a time conflict" card, and sees prerequisite
warnings and elective suggestions.

**Mobile-first:** write every component for a 390 px phone first (no breakpoint prefix in Tailwind), then add
`md:`/`lg:` classes for bigger screens. On desktop (`lg`, ≥ 1024 px) the same day cards sit in 5 columns side by side
and Find courses / panels move to a right-hand column. Check every step at 390 px before 1280 px.

**Steps 4–8 do not need the Next.js project** (Frontend A is still setting it up in Frontend A Steps 4–14).
You prepare pure TypeScript logic, mock data and component designs, then move them in at Step 9.

### Step 1 · Install tools
- **Do:** Node.js **LTS** (20+), Git, install **uv** (Windows PowerShell: `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`;
  macOS/Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`) – uv also installs Python for you, VS Code with ESLint, Prettier, Tailwind CSS IntelliSense.
- **Done when:** `node -v`, `git --version`, `uv --version` print versions.

### Step 2 · Clone and set your git identity
- **Do:** `git clone https://github.com/ayldzli/UCPERT.git && cd UCPERT`; `git config user.name "<your name>"`;
  `git config user.email "<your GitHub email>"`; after Backend Step 4: `git checkout dev && git pull`.
- **Done when:** `dev` contains the backend.

### Step 3 · Run the backend with demo data and explore the planner API
- **Do:**
  1. `cd backend && uv sync` (no virtual environment to activate)
  2. `uv run python performance/seed_perf_data.py 3` → users `student000@std.yildiz.edu.tr` … with password `LoadTest123!`;
     student000 owns **plan 1** with 6 courses and a MATH221/PSY101 conflict.
  3. `uv run uvicorn app.main:app --reload`, open `/docs`, log in as student000, paste `Bearer <token>` into the
     `authorization` field of each call and try: `GET /plans/1`, `GET /plans/1/conflicts`,
     `GET /plans/1/sections/{id}/alternatives` (PSY101-01's section id from the timetable),
     `GET /plans/1/prerequisites`, `GET /recommendations/electives?plan_id=1&interests=ai`.
  4. Try adding PSY101-02 → 409 "already in your plan as section 01"; remove PSY101-01 (DELETE), add PSY101-02 → 201.
- **Done when:** you have seen a 409 overlap body and understand `conflicts` vs `alternatives`.

### Step 4 · Map the design to components
- **Do:** open `docs/design_idea.pdf` and write `docs/walkthroughs/planner_design_notes.md` (short) mapping each card in
  the design (top to bottom) to a component:
  ```
  App header (Frontend A)  YTU logo · "Student portal" · avatar + name · pill tabs
  /planner (page) – cards stacked on mobile, 2 columns on lg
  ├─ PlanHeaderCard       "Build your semester" · DRAFT PLAN badge (from plan status) · subtitle ·
  │                       "All changes saved"/"Saving…" · semester dropdown (plan picker) ·
  │                       "Export plan" (print) · "Review plan" (share with advisor – stretch, hide if not built)
  ├─ ScheduleCard         "Weekly schedule" · plan name · Week | List toggle
  │  ├─ ConflictBanner    red alert: "1 course conflict · 2 overlapping meetings" + message + "Conflict details" link
  │  ├─ DayCard × 5       "Monday" + "2 classes", or red card with "⚠ Conflict" when any block conflicts
  │  │   └─ CourseBlock   code, title, time range, section/location; own colour per course; red + ⚠ if conflict
  │  ├─ TimeUnavailableNote  sections without published times
  │  └─ ScheduleSummary   "5 courses · 16 credits · 13.5 hrs / week" + legend "Red = overlap"
  ├─ FindCoursesCard      search · "All subjects" + "Open seats" filters · "N courses available" ·
  │                       course cards (code, credits, title, days · time, section, seats, "+ Add") · "View all"
  ├─ ResolveConflictCard  "Resolve a time conflict" · overlap summary · TRY ANOTHER SECTION · "Switch section →"
  ├─ PrerequisitePanel    (not in design – same card style)
  └─ ElectivePanel        (not in design – same card style)
  ```
  Leave out what the design shows but UCPERT doesn't have (drag-and-drop "Drag a course", Overview / Degree progress /
  Registration tabs).
- **Done when:** notes committed (on your first branch at Step 9) and shown to Frontend A.

### Step 5 · Mock data fixtures
- **Where:** scratch folder for now (e.g. `~/ucpert-scratch/fixtures/`)
- **Do:** save real responses from Step 3 as JSON files: `timetable_conflict.json` (GET /plans/1),
  `timetable_clean.json`, `conflicts.json`, `overlap_409.json` (the full error body), `alternatives.json`,
  `alternatives_none.json`, `prerequisites.json`, `electives.json`, `electives_unavailable.json`.
  Copy them straight from `/docs` responses or API_CONTRACT.md – do not invent fields.
- **Done when:** 9 fixture files exist.

### Step 6 · Schedule logic (pure TypeScript)
- **Where:** scratch `timetable.ts`
- **Do:** functions with no React in them, so they are easy to unit test:
  1. `toMinutes("10:30") → 630`.
  2. `visibleDays(timetable)` → `MON`–`FRI`, plus `SAT`/`SUN` only if they have blocks.
  3. `dayHasConflict(blocks)` → true if any block has `conflict: true` (drives the red DayCard).
  4. `courseColor(code, allCodes)` → one of the design's course colours (`blue`, `purple`, `green`, `amber`,
     then repeat), assigned in a **stable** order (sorted course codes) so a course keeps its colour when others are
     added or removed. Red is never a course colour – it only means conflict.
  5. `weeklyHours(timetable)` → sum of all block durations in hours (design: "13.5 hrs / week").
  6. `summary(timetable, conflicts)` → `{ courses, credits, hours, conflictCourses, overlappingMeetings }` for the
     banner text "1 course conflict · 2 overlapping meetings" (distinct course pairs, and number of overlap entries).
  7. `uniqueCourses(timetable)` → one entry per section with all its meetings (for the List view).
- **Done when:** functions written with JSDoc; test cases listed as comments (become tests at Step 10).

### Step 7 · Design `DayCard` + `CourseBlock` on mock data
- **Do:** sketch the JSX (scratch) with Tailwind, **mobile layout first**, copying the design:
  - DayCard: light grey card, title "Monday" left, "2 classes" right; blocks stacked with a small gap.
    Conflict day: light red background, red border, right side "⚠ Conflict" instead of the class count.
  - CourseBlock: rounded card with a 1 px border in the course colour and a light tint of it as background;
    lines: **code** (small caps/bold), **title**, time range (`10:30–11:45 AM`), then section/location in small text.
    Conflict block: red border, light red background, red text **and** a ⚠ icon top-right.
  - Each block is a `<button>` with
    `aria-label="PSY 101 Intro to Psych, Tuesday 10:30 to 11:45 AM, section 01, conflict"`.
  - Desktop (`lg:`): the five DayCards become `lg:grid lg:grid-cols-5` columns of equal width.
- **Done when:** markup ready to paste in at Step 11.

### Step 8 · Design the add / resolve conflict flow
- **Do:** write the state flow in your notes (it matches the design's "Resolve a time conflict" card):
  ```
  "+ Add" clicked → addSection(planId, sectionId)
    201 → refresh plan + conflicts; header shows "All changes saved"
    409 & isOverlapError → open ResolveConflictCard as a bottom sheet (mobile) / dialog (lg) with:
         overlap summary ("These courses overlap for 30 minutes on Tuesday and Thursday."),
         TRY ANOTHER SECTION list (alternatives) each with "Switch section →",
         "Add anyway" (force=true) and "Cancel"
    409 other (duplicate / same course) → toast with server text
    404 → toast; 401 → handled globally by api.ts
  Existing conflicts in the plan → the same ResolveConflictCard shown **inline** below Find courses (as in the design),
  using GET /plans/{id}/sections/{id}/alternatives; "Switch section" = remove old + add new.
  ```
- **Done when:** flow written down.

### Step 9 · Start your branch on top of A's setup
- **Depends:** Frontend A Step 14 · **Branch:** `feature/frontend-planner`
- **Do:** `git checkout dev && git pull && git checkout -b feature/frontend-planner`;
  `cd frontend && npm install && cp .env.example .env.local && npm run dev`; read A's `src/lib/api.ts` and
  `src/lib/types.ts` – you use **only** those for API calls. Move your fixtures to `src/test/fixtures/planner/`
  and type them (`import fixture from "..."; const t = fixture as Timetable;`).
- **Done when:** dev server runs; fixtures compile with the shared types.

### Step 10 · `src/lib/timetable.ts` + unit tests
- **Do:** move Step 6 code in; write `src/lib/timetable.test.ts`:
  `toMinutes`; `visibleDays` hides empty weekend and shows SAT when used; `dayHasConflict` true for TUE in the
  conflict fixture and false for MON; `courseColor` gives the same colour to a course after another course is
  added; `weeklyHours` on the fixture; `summary` gives "1 course conflict · 2 overlapping meetings" numbers for the
  MATH221/PSY101 fixture; `uniqueCourses` lists MATH221 once with two meetings.
- **Done when:** ≥8 tests pass.

### Step 11 · `ScheduleCard`, `DayCard`, `CourseBlock` components
- **Files:** `src/components/planner/ScheduleCard.tsx`, `DayCard.tsx`, `CourseBlock.tsx`, `ScheduleSummary.tsx`
- **Do:**
  1. Paste Step 7 markup in; use Frontend A's design tokens (colours, radius, card style) and `format.ts`
     (12-hour times like the design: `10:30–11:45 AM`).
  2. ScheduleCard header: "Weekly schedule", plan name, **Week | List** segmented toggle.
     **Week** = DayCards (stacked on mobile, 5 columns on `lg`). **List** = `uniqueCourses` as one compact row per course.
  3. ScheduleSummary under the days: "5 courses · 16 credits · 13.5 hrs / week" and legend "▢ Red = overlap".
  4. Empty plan → EmptyState "Add courses to build your week".
- **Done when:** the conflict fixture at 390 px looks like the design (Tuesday/Thursday red with "⚠ Conflict",
  MATH 221 and PSY 101 red, ECON 101 green), and at 1280 px shows five columns.

### Step 12 · `/planner` page skeleton
- **File:** `src/app/planner/page.tsx`
- **Do:** wrap in `RequireAuth role="student"`; mobile layout = the design's cards stacked in one column in this order:
  PlanHeaderCard, ScheduleCard, FindCoursesCard, ResolveConflictCard, PrerequisitePanel, ElectivePanel
  (the `lg:` two-column layout comes in Step 25). Use a small `usePlanner(planId)` hook (`src/components/planner/usePlanner.ts`)
  that loads `getTimetable`, `getConflicts`, `getPrerequisites` together and exposes `refresh()`.
- **Done when:** page renders with loading and error states.

### Step 13 · Choose or create a plan ⟶ uses `GET /plans` (Backend Step 6)
- **Depends:** Backend Step 6
- **Do:** on load call `listPlans()`: none → form "Create your plan" with semester input (default "Fall 2026") →
  `createPlan`; one → open it; several → the semester dropdown in `PlanHeaderCard` (Step 14). Keep the chosen id in the URL (`/planner?plan=1`).
  If Backend Step 6 isn't merged yet, temporarily read `?plan=` from the URL only and leave a `TODO(Backend Step 6)`.
- **Done when:** a new student gets a create form; student000 opens plan 1.

### Step 14 · `PlanHeaderCard`
- **Do:** the "Build your semester" card: title, subtitle "A little planning. A better week. Add courses and find your
  balance.", status badge (`empty`/`valid_draft` → "DRAFT PLAN", `has_conflicts` → "HAS CONFLICTS",
  `shared` → "SHARED", `reviewed` → "REVIEWED"), "All changes saved" / "Saving…" (from the add/remove request state),
  semester dropdown = plan picker (+ "New plan…"), **Export plan** = `window.print()` with a print stylesheet that
  hides buttons, **Review plan** = opens Step 29's share form (hide the button if Step 29 is not built).
  Buttons full-width-friendly on mobile (wrap), inline on `md:`.
- **Done when:** header matches the design for the fixture plan at 390 px.

### Step 15 · `FindCoursesCard` (search + Add)
- **File:** `src/components/planner/FindCoursesCard.tsx`
- **Do:** as in the design: title "Find courses", search box "Search name or course code" → `searchCourses({ q })`,
  filter buttons **All subjects** (client-side, by code prefix: CS, MATH, PSY, …) and **Open seats**
  (client-side `available_seats > 0`), "N courses available", then one card per **section**: code + "3 credits",
  title, days · time (`Tu Th · 12:00–1:15 PM`), "Section 01", "18 seats open", and **+ Add**. Show 3 cards and a
  "View all N courses →" link that expands the list. Add is disabled ("In plan") if the section is already planned,
  shows "Full" when `available_seats === 0`, and "Time not published" when `time_unavailable`.
  Reuse Frontend A's `CourseCard` (with `renderSectionAction`) if it is merged and matches; otherwise build this card.
- **Done when:** searching "psy" shows both PSY 101 sections with Add buttons at 390 px.

### Step 16 · Add flow + `ResolveConflictCard`
- **File:** `src/components/planner/ResolveConflictCard.tsx`
- **Do:** implement Step 8. One component, two placements:
  - **Inline card** (design, bottom of the page) when the plan already has conflicts.
  - **Bottom sheet on mobile / centred dialog on `lg`** when an Add returns 409 overlap
    (`role="dialog"`, `aria-modal`, focus trapped, Esc closes).
  Content exactly as in the design: "⚠ Resolve a time conflict", sentence "These courses overlap for 30 minutes on
  Tuesday and Thursday." (compute minutes/day names from the overlaps), a light red box with both courses and their
  times, **TRY ANOTHER SECTION**, each alternative as "PSY 101–02 · M W F · 12:00–12:50 PM" + "No conflicts · 14 seats
  open" + **Switch section →**. For the 409 case also **Add anyway** and **Cancel**. No alternatives →
  "No other section fits your current plan."
- **Done when:** adding PSY101-01 to a plan with MATH221 opens the sheet; "Switch section" adds PSY101-02;
  "Add anyway" adds PSY101-01 and Tuesday/Thursday turn red.

### Step 17 · Course details + Remove
- **Do:** tapping a CourseBlock opens a bottom sheet on mobile (popover on `lg`): code, title, section, all meetings,
  location, conflict info, **Remove from plan** (`removeSection` → refresh) and, for a conflicting block,
  **Try another section** (opens the ResolveConflictCard for it, Step 19).
- **Done when:** removing PSY101-01 clears the red state on MATH221 and on the Tuesday/Thursday cards
  (US-09: timetable and conflicts update).

### Step 18 · `ConflictBanner` + `TimeUnavailableNote`
- **Do:** banner at the top of ScheduleCard, as in the design: red rounded alert with a ⚠ circle icon, bold
  "1 course conflict · 2 overlapping meetings", then the first overlap message rewritten like the design
  ("MATH 221 and PSY 101 overlap Tue & Thu, 10:30–11:00 AM. Choose another section before registering.") and a
  **Conflict details** link that scrolls to the ResolveConflictCard. Hidden when there are no conflicts.
  Under the days: each `time_unavailable` message as an amber note (it is **not** conflict-free, NFR-REL-01).
  Push your branch (draft PR).
- **Done when:** the conflict fixture shows the banner exactly like the design; the HIST120 fixture shows the note.

### Step 19 · Switch section for existing conflicts
- **Do:** the inline ResolveConflictCard and the "Conflict details" link use
  `getAlternatives(planId, sectionId)` for the conflicting section (pick the one added last, e.g. PSY101).
  **Switch section** = `removeSection(old)` then `addSection(new)`; if the add fails, re-add the old section and show an
  error (never leave the student with a course missing). Tapping a red CourseBlock opens the same card for that block.
- **Done when:** switching PSY101-01 → 02 from the inline card works, the banner disappears and the badge becomes
  "DRAFT PLAN".

### Step 20 · Error states
- **Do:** 404 "No curriculum uploaded yet" → `EmptyState` with link to `/upload`; 409 duplicate/same-course →
  toast with the server text; 503/network → "Can't reach the server" with Retry; never a blank page.
  Outdated plan (`outdated_section_ids` not empty, after the student uploads a new curriculum): show the response's
  `message` in a banner and mark those blocks "Outdated" with a Remove button.
- **Done when:** each case shown once manually (stop the backend to test the network case).

### Step 21 · Loading and empty states
- **Do:** grey skeleton cards (same shapes as the design) while loading; disable Add buttons while a request is running (no double-adds);
  empty plan message.
- **Done when:** fast double-clicking Add sends one request.

### Step 22 · PR: planner core
- **Do:** lint/format/typecheck/test, PR → `dev` (reviewers: A + Backend), merge.
- **Done when:** merged with green CI.

### Step 23 · `PrerequisitePanel`
- **Branch:** `feature/frontend-electives`
- **Do:** first load the report in `usePlanner.ts` next to the timetable (`api.getPrerequisites(id).catch(() => null)`
  – a warning panel must never break the planner; it was taken out until a panel shows it). Then from
  `getPrerequisites`: "All prerequisites met ✓" or a list of `message`s grouped by course, with a
  warning icon + text, in the same white card style as the design. Also mark affected CourseBlocks / Find courses cards
  with a small "Prerequisite missing" line. Refresh after every change.
- **Done when:** adding CS341 shows two warnings (CS201, MATH221).

### Step 24 · `ElectivePanel` ⟶ uses `fitting_section_ids` (Backend Step 8)
- **Depends:** Backend Step 8
- **Do:** interest chips (ai, software, social, arts – multi-select) → `getElectives({ planId, interests })`;
  each suggestion: code, title, credits, category, reasons as bullet points, **Add** (uses the first id in
  `fitting_section_ids`; goes through the same add flow as Step 16). `available: false` → show `message`.
  Empty list → "No electives currently fit your prerequisites and timetable."
- **Done when:** choosing "ai" ranks CS318 first; Add puts it in the Friday card.

### Step 25 · Desktop layout and the List view
- **Do:** mobile is already done (Steps 11–24). Now the bigger screens:
  1. `md:` (≥ 768 px): page max width, cards get more padding, Find courses shows 2 cards per row.
  2. `lg:` (≥ 1024 px): page becomes 2 columns – left: PlanHeaderCard + ScheduleCard (5 day columns),
     right (≈ 360 px): FindCoursesCard, ResolveConflictCard, PrerequisitePanel, ElectivePanel.
  3. Finish the **List** view of the Week | List toggle (one row per course: code, title, days · time, section,
     conflict marker, remove button).
  4. Check 390, 768, 1024 and 1440 px widths; nothing overflows horizontally at any width.
- **Done when:** usable at all four widths; all actions (add, remove, switch) reachable on each.

### Step 26 · Component tests (your 4.4b evidence)
- **Do:** React Testing Library, `vi.mock("@/lib/api")`, fixtures from Step 5, Arrange–Act–Assert comments:
  1. `DayCard.test.tsx` / `ScheduleCard.test.tsx` – a conflict day shows "Conflict" text **and** the conflict style;
     conflicting blocks have the ⚠ icon and "conflict" in their aria-label; normal days show "2 classes";
     Week | List toggle switches views; empty plan message.
  2. `ResolveConflictCard.test.tsx` – shows both courses, "overlap for 30 minutes on Tuesday and Thursday", and the
     alternative; "Switch section" calls `addSection` with the alternative's id; "Add anyway" calls with `force=true`;
     "No other section fits" when none.
  3. `FindCoursesCard.test.tsx` – Add disabled ("In plan") for a planned section; "Full" for 0 seats; "Open seats" filter hides full sections.
  4. `PrerequisitePanel.test.tsx` – shows each warning; "All prerequisites met" when empty.
  5. `ElectivePanel.test.tsx` – shows reasons; shows unavailable message.
  6. `planner/page` or `usePlanner` – a 409 overlap from `addSection` opens the ResolveConflictCard sheet.
- **Done when:** ≥12 tests pass (plus Step 10's); run `npm run test:coverage` once and note your files' %.

### Step 27 · Playwright E2E: TC-31 conflict flow
- **Branch:** `feature/frontend-e2e-b`
- **Do:** `e2e/planner-conflict.spec.ts` (backend running):
  1. Register a unique student, upload `docs/curriculum_template.json` (via API with `request.post` to save time, or UI).
  2. Open `/planner`, create "Fall 2026".
  3. Add MATH221-01 → visible in the Tuesday and Thursday cards.
  4. Add PSY101-01 → the Resolve sheet says "overlap for 30 minutes on Tuesday and Thursday"; click **Add anyway** →
     Tuesday/Thursday cards show "Conflict"; banner visible.
  5. In the inline "Resolve a time conflict" card click **Switch section →** (PSY 101–02) → no "Conflict" text left;
     banner gone.
  6. Tap MATH 221 → **Remove from plan** → it disappears.
- **Done when:** passes in the `mobile` project first (the design is mobile-first), then in `chromium`.

### Step 28 · Accessibility test on the planner
- **Do:** `e2e/planner-a11y.spec.ts`: with a conflicting plan loaded and the ResolveConflictCard sheet open, run
  `AxeBuilder` → no `serious`/`critical` violations. Also assert keyboard use: Tab reaches the first block,
  Enter opens details, Esc closes the sheet.
- **Done when:** passes; fixes committed.

### Step 29 · (Stretch) Share with advisor + advisor view
> ✅ **Done** (PR "Advisor inbox"): `ShareWithAdvisor` sheet behind "Review plan", `/advisor` inbox,
> `/advisor/[token]` review page, advisor tab in the header, unit tests and `e2e/advisor.spec.ts`. Continue at Step 30.

- **Do:** "Share with advisor" button (email input → `sharePlan` → show link `/advisor/<token>`); under it the plan's
  active links from `GET /plans/{id}/shares` with a "Stop sharing" button each (`DELETE /plans/{id}/share/{token}`).
  `src/app/advisor/page.tsx` (`RequireAuth role="advisor"`): the advisor's inbox from `GET /shared` – one card per
  shared plan (student, semester, status) linking to `/advisor/<token>`.
  `src/app/advisor/[token]/page.tsx` with `RequireAuth role="advisor"`: read-only `ScheduleCard` (no Add/Remove), conflict banner,
  prerequisite warnings, comment box → `submitReview`. Back on the student's planner, show `advisor_comment`
  (from `GET /plans/{id}`) in the plan header card once the plan is "Reviewed". One component test.
  Demo advisor: `cd backend && uv run python scripts/create_advisor.py hoca@yildiz.edu.tr "Dr. Aydin"`.
- **Done when:** an advisor account sees the plan in its inbox, opens it and submits a review; the student sees
  status "Reviewed" and the advisor's comment.

### Step 30 · PR: panels + E2E
- **Do:** lint/format/typecheck/test + `npm run e2e` locally, PR → `dev`, merge.
- **Done when:** merged with green CI.

### Step 31 · Log UI bugs
- **Do:** every bug you found while building/testing (even if fixed) → defect row **BUG-30, BUG-31 …**
  (backend uses BUG-01…29): description, severity, status, and the test that now covers it.
  Examples worth checking: overlapping blocks drawn on top of each other, double-add on fast clicks,
  stale conflict banner after remove.
- **Done when:** table rows written in the report.

### Step 32 · Write report section 4.4b
- **File:** `docs/d4_report/report.html`
- **Do:** "4.4b Weekly planner (Frontend B)": components tested and scenarios, one Arrange–Act–Assert snippet
  (the ResolveConflictCard "Switch section" test is a good one), E2E TC-31 steps + screenshot of the passing run, axe result.
  In section 3 add your UI test cases as TC-40…TC-49 and update TC-31's "Executed by".
- **Done when:** section written.

### Step 33 · Evidence screenshots
- **Do:** real terminal screenshots of `npm run test` and `npm run e2e` (your specs), a screenshot of the planner
  at 390 px showing a conflict and the Resolve card, next to the same view in the design → `docs/d4_evidence/frontend_b_*.png`; PR → `dev`.
- **Done when:** PR merged.

### Step 34 · Final check on `dev`
- **Do:** pull `dev`, run backend + frontend, click through: register → upload → planner → conflict → switch →
  electives. Any break → fix PR immediately and tell the team.
- **Done when:** full flow works on `dev`.

