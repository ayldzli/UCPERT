# Frontend A walkthrough – Steps 1–34

**Owner:** frontend developer A · **Area:** `frontend/` (setup, shared code, auth, upload, catalogue),
`.github/workflows/frontend-tests.yml`, report sections 2.4 + 4.4a.
**Read first:** [README.md](README.md) (rules, design rules, who waits for whom), [API_CONTRACT.md](API_CONTRACT.md) and the
design **`docs/design_idea.pdf`** (a 393 px phone screen). Every page you build must look like it and is built
**mobile-first**: style for a 390 px phone first (no Tailwind prefix), then add `md:`/`lg:` for bigger screens.

> **AI agent instructions:** do exactly one step at a time, in order. After each step run its "Done when" check,
> show the result to your human and wait for confirmation. Only edit `frontend/`, the frontend workflow and
> `docs/`. Never edit `backend/`. Every API call must go through `src/lib/api.ts` and use the types in
> `src/lib/types.ts`, which must match API_CONTRACT.md exactly. Run `npm run lint && npm run test` before every commit.

**Why your setup comes first:** Frontend B builds the planner on top of your project setup (Steps 4–14).
Finish and merge Step 14 as early as possible – Frontend B Step 9 waits for it.

**Stack (from the SDP):** Next.js (App Router, TypeScript) · Tailwind CSS · ESLint + Prettier · Vitest +
React Testing Library (component tests) · Playwright (+ `@axe-core/playwright`) (end-to-end).

### Step 1 · Install tools
- **Do:** install Node.js **22 LTS** (22.22.2 or newer; Node 20 no longer works with the test tools; check `node -v`), Git, install **uv** (Windows PowerShell: `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`;
  macOS/Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`) – uv also installs Python for you, VS Code with the ESLint,
  Prettier and Tailwind CSS IntelliSense extensions.
- **Done when:** `node -v`, `npm -v`, `git --version`, `uv --version` all print versions.

### Step 2 · Clone and set your git identity
- **Do:**
  1. `git clone https://github.com/ayldzli/UCPERT.git && cd UCPERT`
  2. `git config user.name "<your name>"`, `git config user.email "<your GitHub email>"`
  3. After the backend PR is merged (Backend Step 4): `git checkout dev && git pull`.
- **Done when:** `git log -1` on `dev` shows the D4 backend commit.

### Step 3 · Run the backend and try the API
- **Do:**
  1. `cd backend && uv sync` (no virtual environment to activate)
  2. `uv run uvicorn app.main:app --reload` → open `http://localhost:8000/docs`.
  3. In `/docs` use "Try it out": `POST /auth/register`, then `POST /auth/login` and copy `access_token`.
     Protected endpoints show an `authorization` header field – paste `Bearer <token>` into it.
     Upload `docs/curriculum_template.json` with `POST /curriculum/upload`, then `GET /courses` with `q=cs`.
  4. Trigger each error once: wrong password (401), upload a `.txt` (415), upload `{"courses": []}` (400).
     Compare with API_CONTRACT.md.
  5. Approve the backend PR if asked (Backend Step 4).
- **Done when:** you have seen 200/201, 400, 401 and 415 responses with your own eyes.

### Step 4 · Create the Next.js project
- **Branch:** `feature/frontend-setup` (from `dev`)
- **Do:**
  1. `git checkout dev && git pull && git checkout -b feature/frontend-setup`
  2. The repo has an empty `frontend/package.json` that blocks the generator: `git rm frontend/package.json`.
  3. From the repo root:
     `npx create-next-app@latest frontend --ts --eslint --tailwind --app --src-dir --import-alias "@/*" --use-npm`
     (answer "No" to Turbopack questions if asked; accept defaults otherwise).
  4. `cd frontend && npm run dev` → `http://localhost:3000` shows the starter page.
- **Done when:** the starter page loads and `npm run build` succeeds.

### Step 5 · Clean up, folder structure and design tokens
- **Do:**
  1. Replace `src/app/page.tsx` with a placeholder "UCPERT" heading; reduce `src/app/globals.css` to the Tailwind
     import(s) the generator created.
  2. Create folders (add an empty `.gitkeep` where needed):
     ```
     src/lib/          api.ts, types.ts, auth-context.tsx, format.ts
     src/components/   shared UI (A); src/components/planner/ is reserved for B
     src/app/login/  src/app/register/  src/app/upload/  src/app/courses/   (A)
     src/app/planner/  src/app/advisor/                                     (B – leave empty)
     src/test/         setup.ts, fixtures/
     e2e/              Playwright tests
     ```
  3. **Design tokens from `docs/design_idea.pdf`** – put them in the Tailwind theme (CSS variables in `globals.css`
     with `@theme`, or `tailwind.config` – whichever the generated project uses) so A and B use the same names:
     - page background very light grey-blue (≈ `#f4f6fa`); cards white, 1 px light border (≈ `#e3e7ee`),
       radius ≈ 16 px, padding ≈ 24 px on mobile;
     - `primary` dark navy (≈ `#24489b`, the "Review plan" button and active tab);
     - `conflict` red (text ≈ `#c62d3c`, background ≈ `#fdf0f1`, border ≈ `#e8a3ab`);
     - course colours, each as text/border + light background: `course-blue`, `course-purple`, `course-green`,
       `course-amber` (read them off the CS 201, ENG 210, ECON 101 and CS 201 LAB blocks);
     - text: near-black headings, grey secondary text (≈ `#6b7280`);
     - font: Inter via `next/font/google`; headings regular weight and large ("Build your semester"), labels small.
     Pick the exact values with a colour picker on the PDF; write them once, never hard-code hex values in components.
  4. `src/app/design-check/page.tsx`: a throw-away page showing every token (swatches + sample card) so B can see them.
- **Done when:** structure committed; app builds; the design-check page shows all tokens.

### Step 6 · Prettier + lint scripts
- **Do:**
  1. `npm i -D prettier eslint-config-prettier prettier-plugin-tailwindcss`
  2. `.prettierrc`: `{ "semi": true, "singleQuote": false, "printWidth": 100, "plugins": ["prettier-plugin-tailwindcss"] }`
     and `.prettierignore`: `.next`, `node_modules`, `coverage`, `playwright-report`, `test-results`.
  3. Add `prettier` (eslint-config-prettier) as the **last** entry of the ESLint config the generator made
     (`eslint.config.mjs`), so ESLint doesn't fight Prettier.
  4. `package.json` scripts – keep the generator's `lint` script (if it is `next lint` and that prints a deprecation
     notice, use `"lint": "eslint ."`), and add `"format": "prettier --write ."`, `"format:check": "prettier --check ."`,
     `"typecheck": "tsc --noEmit"`.
  5. `npm run format && npm run lint && npm run typecheck`.
- **Done when:** all three commands pass with no errors.

### Step 7 · Environment variable for the API URL
- **Do:**
  1. `frontend/.env.example`: `NEXT_PUBLIC_API_URL=http://localhost:8000` (committed).
  2. Copy to `frontend/.env.local` (git-ignored by Next.js – verify with `git status`).
- **Done when:** `process.env.NEXT_PUBLIC_API_URL` is readable in the app; `.env.local` not tracked.

### Step 8 · `src/lib/types.ts` – types for every API object
- **Do:** write TypeScript types that mirror API_CONTRACT.md **field-for-field**:
  `User`, `LoginResponse`, `ApiErrorBody` (`{ error: string; details?: FieldError[] | OverlapDetails }`),
  `FieldError`, `UploadResult`, `ActiveCurriculum`, `Meeting`, `Section`, `Course`, `CourseList`,
  `PlanSummary` (GET /plans), `Plan` (create), `TimetableBlock`, `Timetable`, `ConflictPair`, `ConflictReport`,
  `Alternative`, `AlternativesResponse`, `OverlapDetails` (`{ conflicts: ConflictPair[]; alternatives: Alternative[] }`),
  `AddSectionResponse`, `PrerequisiteWarning`, `PrerequisiteReport`, `ElectiveSuggestion`, `ElectiveResponse`,
  `PlanStatus` = `"empty" | "valid_draft" | "has_conflicts" | "shared" | "reviewed"`,
  `Day` = `"MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN"`.
  Nullable fields (`instructor`, `location`, `available_seats`, `actual_grade`, `credits`) are `T | null`.
- **Done when:** `npm run typecheck` passes; B reviews the file in your PR.

### Step 9 · `src/lib/api.ts` – the only place that calls the backend
- **Do:**
  1. `class ApiError extends Error { status: number; body: ApiErrorBody }`.
  2. `request<T>(path, { method, json, formData })`: prefixes `NEXT_PUBLIC_API_URL`; adds
     `Authorization: Bearer <token>` if a token is stored; sends JSON or FormData; for 204 returns `undefined`;
     on non-2xx parses the JSON error body and throws `ApiError`; on network failure throws
     `ApiError(0, { error: "Cannot reach the server. Is the backend running?" })`.
  3. On **401** (except from `/auth/login`): clear the token and call a registered `onUnauthorized` callback
     (the auth context redirects to `/login`).
  4. Token helpers: `getToken/setToken/clearToken` using `localStorage` key `ucpert_token`
     (guard `typeof window !== "undefined"`).
  5. One exported function per endpoint, e.g. `login`, `register`, `logout`, `me`, `uploadCurriculum(file)`,
     `activeCurriculum`, `searchCourses({ q, electivesOnly, limit, offset })`, `listPlans`, `createPlan(semester)`,
     `getTimetable(planId)`, `addSection(planId, sectionId, force=false)`, `removeSection(planId, sectionId)`,
     `getConflicts`, `getAlternatives`, `getPrerequisites`, `getElectives({ planId, interests, limit })`,
     `sharePlan`, `getSharedPlan`, `submitReview`.
  6. Helper `isOverlapError(e): e is ApiError & { body: { details: OverlapDetails } }` – true when status 409 and
     `details` has a `conflicts` array. B uses it.
  7. Helper `fieldErrors(e): Record<string, string>` mapping `details[].field → message`.
- **Done when:** typecheck passes; functions cover every endpoint in API_CONTRACT.md.

### Step 10 · Auth context + route guard
- **Do:**
  1. `src/lib/auth-context.tsx` (`"use client"`): `AuthProvider` holding `user: User | null`, `loading`,
     `login(email, password)`, `logout()`, `refresh()`. On mount, if a token exists call `me()`.
     Register `onUnauthorized` → set user null + `router.push("/login")`.
  2. `src/components/RequireAuth.tsx`: shows a spinner while loading; redirects to `/login` if no user;
     optional `role` prop ("student" | "advisor") → shows "Not available for your account" if wrong role.
  3. Wrap `src/app/layout.tsx` children in `AuthProvider`.
- **Done when:** visiting a page wrapped in `RequireAuth` while logged out lands on `/login`.

### Step 11 · App header (from the design) and layout
- **Do:**
  1. `src/components/AppHeader.tsx` – the top card in the design, mobile first:
     - row 1: navy square logo with a building icon, "YTU" + small caps "STUDENT PORTAL"; right: round avatar with the
       user's initials ("EY"), name, chevron → menu with **Log out**.
     - row 2: **pill tabs** that wrap onto two lines on a phone: **Course planner** (`/planner`), **Courses**
       (`/courses`), **Curriculum** (`/upload`). Active tab = navy text + navy border + light blue fill
       (`aria-current="page"`). Leave out Overview / Degree progress / Registration (not in UCPERT's scope).
     - Logged out: logo only + "Log in".
  2. `src/app/layout.tsx`: page background colour, content column `max-w-screen-sm` on mobile, wider on `lg:`
     (B needs ~1200 px for the planner), cards spaced ≈ 16 px apart.
  3. `lg:` the header becomes one row (logo · tabs · user).
  4. `npm i lucide-react` (icons used in the design: building, ⚠, →, ⌄, +, search, download).
  5. **Shared UI pieces** in the design's style (B uses them too, so they must be in this setup PR):
     `Card` (white, border, radius, padding), `Button` (primary navy / secondary white-bordered / danger;
     optional leading icon like "→ Review plan", "⤓ Export plan"), `PillButton` (the "Fall 2026 ⌄" /
     "All subjects ⌄" style), `Badge` (the "DRAFT PLAN" style), `Alert` (red/amber/green, icon + title + text –
     the conflict banner style), `ErrorAlert` (an `Alert` showing `ApiError` text + optional field list),
     `Spinner`, `EmptyState` (title + text + optional action link). Show them on the design-check page.
- **Done when:** at 390 px the header matches the design's top card; at 1280 px it is a single row; all shared
  pieces visible on `/design-check`.

### Step 12 · Vitest + React Testing Library setup
- **Do:**
  1. `npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom @testing-library/user-event @testing-library/jest-dom vite-tsconfig-paths @vitest/coverage-v8`
  2. `vitest.config.mts`: plugins `react()` and `tsconfigPaths()`, `test.environment: "jsdom"`,
     `test.setupFiles: ["./src/test/setup.ts"]`, `test.include: ["src/**/*.test.{ts,tsx}"]` (so `e2e/` is excluded),
     coverage provider `v8`.
  3. `src/test/setup.ts`: `import "@testing-library/jest-dom/vitest";` and clear `localStorage` after each test.
  4. Scripts: `"test": "vitest run"`, `"test:watch": "vitest"`, `"test:coverage": "vitest run --coverage"`.
  5. First tests `src/lib/api.test.ts` (mock `fetch` with `vi.stubGlobal`):
     sends bearer token; parses `{error, details}` into `ApiError`; 204 returns undefined; network failure message;
     `isOverlapError` true only for 409 with conflicts; `fieldErrors` maps fields.
  6. **Formatting helpers** `src/lib/format.ts`, matching the design's text exactly:
     `formatTimeRange("10:30", "11:45")` → `"10:30–11:45 AM"`, `("12:00", "13:15")` → `"12:00–1:15 PM"`,
     `("11:00", "13:00")` → `"11:00 AM–1:00 PM"` (en dash, AM/PM once when both match);
     `formatDays(meetings)` → `"Tu Th"`, `"M W F"`; `dayName("TUE")` → `"Tuesday"`; `courseCode("PSY101")` → `"PSY 101"`.
     Tests in `src/lib/format.test.ts` (≥6 cases). B uses these everywhere.
- **Done when:** `npm run test` shows ≥12 passing tests (api + format).

### Step 13 · Playwright setup
- **Do:**
  1. `npm i -D @playwright/test @axe-core/playwright && npx playwright install chromium`
  2. `playwright.config.ts`: `testDir: "e2e"`, `baseURL: "http://localhost:3000"`,
     `webServer: { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true }`,
     projects: `chromium` (Desktop Chrome) and `mobile` (`devices["Pixel 7"]`).
  3. Script `"e2e": "playwright test"`. **The backend must already be running** on :8000 – write this at the top
     of `e2e/README.md`.
  4. `e2e/smoke.spec.ts`: home page loads and shows "UCPERT".
  5. Add `playwright-report/`, `test-results/` to `frontend/.gitignore`.
- **Done when:** `npm run e2e` passes the smoke test.

### Step 14 · Frontend CI workflow + merge ⟶ unblocks Frontend B
- **Do:**
  1. `.github/workflows/frontend-tests.yml`:
     ```yaml
     name: frontend-tests
     on:
       pull_request:          # no "paths" filter – see the note below
       push:
         branches: [main, dev]
     jobs:
       frontend:              # not "test": that name is already the backend check
         runs-on: ubuntu-latest
         defaults: { run: { working-directory: frontend } }
         steps:
           - uses: actions/checkout@v4
           - uses: actions/setup-node@v4
             with: { node-version: 22, cache: npm, cache-dependency-path: frontend/package-lock.json }
           - run: npm ci
           - run: npm run lint
           - run: npm run format:check
           - run: npm run typecheck
           - run: npm run test
           - run: npm run build
     ```
     (Playwright runs locally only this week – it needs the backend.)
     **Why no `paths` filter:** once this check is *required* by branch protection, a check that never starts
     (because a PR only touches `backend/` or `docs/`) would block that PR forever.
  2. Push, open PR → `dev`, request review from Frontend B **and** Backend.
  3. Merge, then ask Backend to add **`frontend`** as a second required check on `dev` and `main` (Backend Step 5).
  4. Message Frontend B: "setup merged – start Frontend B Step 9".
- **Done when:** PR merged with all CI steps green and Frontend B told.

### Step 15 · Login page
- **Branch:** `feature/frontend-auth`
- **Do:**
  1. `src/components/LoginForm.tsx`: email + password inputs with `<label>`s, **Log in** button
     **disabled until both fields are non-empty**, disabled + "Logging in…" while submitting.
  2. On 401 show the server's `error` text in an `role="alert"` box; on success `router.push("/planner")`.
  3. `src/app/login/page.tsx` renders it centred; link "No account? Register".
- **Done when:** you can log in with a real user and land on `/planner` (empty page for now).

### Step 16 · Register page
- **Do:**
  1. `src/components/RegisterForm.tsx`: full name, email, password (≥ 8, show hint), student number (optional),
     department (optional), role select (Student default / Academic advisor). When "Academic advisor" is chosen,
     show an extra "Advisor code" input and send it as `advisor_code` (advisors need the department's code – see
     API_CONTRACT; a 403 names the field `advisor_code`).
  2. On 400/403 show each `details[].message` under its input (use `fieldErrors`); on 409 show the error at the top.
  3. On 201 log the user in automatically and go to `/upload` (students) or `/advisor` (advisors – B's inbox page).
- **Done when:** registering twice with the same email shows the 409 message; invalid email + short password show
  two field messages.

### Step 17 · Home redirect
- **Do:** `src/app/page.tsx`: logged in → `/planner`; logged out → `/login`.
- **Done when:** visiting `/` sends you to the right page.

### Step 18 · Logout
- **Do:** the AppHeader user menu "Log out" calls `logout()` (POST /auth/logout, ignore errors), clears token, goes to `/login`.
- **Done when:** after logout, the browser back button to `/courses` redirects to `/login` (US-03).
- **Also (account deletion, beyond the SRS):** user menu → "Delete account" opens a confirmation dialog that says
  what will be deleted and that it cannot be undone, asks for the current password and calls `deleteAccount(password)`
  (`DELETE /auth/me`). 204 → clear token, go to `/`; 403 → show the message under the password field; 429 → show it
  with the wait time. Add `deleteAccount` to `api.ts` and one component test (wrong password shows the field error).
- **Done when (deletion):** deleting a test account logs you out and that email/password can no longer log in.

### Step 19 · Upload page – form
- **Branch:** `feature/frontend-courses` (from `dev` after Step 22 merge, or continue)
- **Do:**
  1. `src/components/UploadForm.tsx`: file input `accept=".json,.pdf,.xlsx"`, a drop zone, the chosen filename,
     **Upload** button (disabled until a file is chosen), and a link to download the templates
     (`docs/curriculum_template.json`, later `.xlsx` – copy them into `frontend/public/templates/`).
  2. Client-side check: reject other extensions immediately with the same wording as the server's 415.
  3. Wrap `/upload` in `RequireAuth role="student"`.
- **Done when:** choosing a file enables the button.

### Step 20 · Upload page – results and errors
- **Do:**
  1. 201 → green box: "Curriculum validated – 12 courses (Computer Engineering (B.Sc.))" + button "Go to planner".
  2. 400 → red box with the `error` and a **list of every `details` item** as `field – message`
     (e.g. `courses[2].sections[0].meetings[0].start – '25:00' is not a valid HH:MM time.`), so the student can fix
     the file (NFR-USA-03).
  3. 415 → red box with the message.
  4. Below the form show the active curriculum (`GET /curriculum/active`): filename, programme, course count, or
     "No curriculum uploaded yet".
  5. Note under the box: "A failed upload does not replace your current curriculum."
- **Done when:** valid template → success; broken JSON → list of errors; `.txt` → 415 message.

### Step 21 · Design pass: login, register, upload (mobile-first)
- **Do:** restyle the three pages with the shared pieces from Step 11 so they look like they belong to the design:
  each page is a `Card` under the AppHeader; big regular-weight title ("Log in", "Create your account",
  "Upload your curriculum") with a grey subtitle line like "A little planning. A better week."; full-width inputs
  and a full-width primary button on mobile, normal width on `md:`; errors use `Alert`. Upload success uses a green
  `Alert`, validation errors a red one listing each field.
  Check at 390 px first, then 1280 px.
- **Done when:** the three pages at 390 px look consistent with the design's cards and buttons.

### Step 22 · PR: auth + upload
- **Do:** `npm run lint && npm run format:check && npm run typecheck && npm run test`, push, PR → `dev`,
  1 approval, merge.
- **Done when:** merged with green CI.

### Step 23 · Catalogue page – list
- **Branch:** `feature/frontend-courses`
- **Do:**
  1. `src/app/courses/page.tsx` (student only): calls `searchCourses({ limit: 50 })`, shows total count.
  2. 404 "No curriculum uploaded yet" → `EmptyState` with link to `/upload`.
  3. Filters row: "Electives only" checkbox (`electives_only=true`).
- **Done when:** the 12 sample courses are listed.

### Step 24 · Search
- **Do:** search box (label "Search name or course code") with 300 ms debounce; updates the URL `?q=`; shows the
  server's "No courses match …" message when `total` is 0; clear button.
- **Done when:** `cs201`, `CS 20`, `psych` behave like the API tests; `%` returns no results.

### Step 25 · `CourseCard` component
- **Do:** `src/components/CourseCard.tsx` shows code, title, credits, "Elective · category" badge, prerequisites
  ("Requires CS 101"), and each section: section code, instructor, meeting times formatted with `format.ts`
  (`Tu Th · 10:30–11:45 AM`),
  seats ("14 seats open", "Full" when 0, nothing when null), and **"Time not published"** when
  `time_unavailable` is true. Optional prop `renderSectionAction?: (section, course) => ReactNode` so B can put an
  "Add" button in it later.
- **Done when:** PSY101 shows two sections; HIST120 shows "Time not published"; CS201-02 shows "Full".

### Step 26 · Design pass: catalogue (mobile-first)
- **Do:** make `/courses` look like the design's **Find courses** card: title "Find courses" with a filter icon,
  search field with a magnifier icon and placeholder "Search name or course code", `PillButton`s **All subjects**
  (code prefix filter) and **Open seats** (hide sections with 0 seats) plus "Electives only", the line
  "N courses available", and `CourseCard`s styled like the design's course cards (code + "3 credits" on top,
  title, `Tu Th · 12:00–1:15 PM`, "Section 01", "18 seats open"). One card per row on mobile, 2 on `md:`, 3 on `lg:`.
- **Done when:** at 390 px the list looks like the design's Find courses card; no horizontal scroll at any width.

### Step 27 · Component tests (your 4.4a evidence)
- **Do:** with React Testing Library + `user-event`, mocking `@/lib/api` with `vi.mock`:
  1. `LoginForm.test.tsx` – button disabled until both fields filled; shows 401 message; calls `login` with typed values.
  2. `RegisterForm.test.tsx` – shows field messages from a 400 body.
  3. `UploadForm.test.tsx` – rejects `.txt` client-side; shows every `details` item from a 400; shows success summary on 201.
  4. `CourseCard.test.tsx` – "Time not published", "Full", prerequisite text.
  5. `courses/page.test.tsx` (or a `CourseSearch` component) – shows no-results message.
  Use Arrange–Act–Assert comments, like the backend tests.
- **Done when:** ≥10 component tests pass; `npm run test:coverage` run once (note the % for the report).

### Step 28 · PR: catalogue
- **Do:** lint/format/typecheck/test, PR → `dev`, 1 approval, merge.
- **Done when:** merged with green CI.

### Step 29 · Playwright E2E: register → upload → catalogue
- **Branch:** `feature/frontend-e2e-a`
- **Do:** `e2e/auth-upload.spec.ts` (backend running locally):
  1. Register a unique user (`e2e+${Date.now()}@std.yildiz.edu.tr`), land on `/upload`.
  2. Upload `../docs/curriculum_template.json` with `setInputFiles`, see the success message.
  3. Go to Courses, search "psych", see PSY101.
  4. Log out, open `/courses`, expect redirect to `/login`.
  5. Second test: wrong password shows "Incorrect email or password."
- **Done when:** both tests pass in the `chromium` project.

### Step 30 · TC-32 mobile layout test
- **Do:** the design is mobile-first, so this is the main layout test. `e2e/mobile.spec.ts` in the `mobile` project
  (Pixel 7, ~412 px) – and add an `iphone` project with `devices["iPhone 13"]` (390 px, closest to the design's 393 px):
  on `/login`, `/upload` and `/courses` assert no horizontal scroll
  (`document.documentElement.scrollWidth <= window.innerWidth`), all three header tabs visible and tappable
  (≥ 44 px tall), and primary buttons fully visible. Take a screenshot of each page next to the design for the report.
- **Done when:** passes on both phone projects.

### Step 31 · Accessibility + Lighthouse
- **Do:**
  1. `e2e/a11y.spec.ts`: run `new AxeBuilder({ page }).analyze()` on `/login`, `/register`, `/upload`, `/courses`;
     expect zero `serious`/`critical` violations. Fix what it finds (labels, contrast).
  2. `npm run build && npm start`, Chrome DevTools → Lighthouse → Mobile → Performance, Accessibility,
     Best practices. Screenshot the scores → `docs/d4_evidence/lighthouse_mobile.png`.
- **Done when:** axe clean; Lighthouse screenshot saved.

### Step 32 · Clean lint/format/test evidence
- **Do:** screenshot one terminal running `npm run lint && npm run format:check && npm run typecheck && npm run test`
  (all green) and one running `npm run e2e` → `docs/d4_evidence/frontend_a_*.png`. Open a PR with the E2E tests + evidence.
- **Done when:** PR merged.

### Step 33 · Write report section 2.4 – Frontend testing strategy
- **File:** `docs/d4_report/report.html`
- **Do:** ~½ page in your own words: component tests (Vitest + RTL, API module mocked), E2E (Playwright, real
  backend on SQLite, desktop + mobile projects), accessibility (axe), static checks (ESLint, Prettier, `tsc`),
  CI workflow, what is not automated in CI yet and why.
- **Done when:** section written.

### Step 34 · Write report section 4.4a + test cases
- **Do:** in 4.4 add "4.4a Accounts, upload and catalogue (Frontend A)": components tested, scenarios, one code
  snippet (Arrange–Act–Assert), E2E summary, screenshots. In section 3 update TC-32/TC-33 "Executed by" and add
  rows for any new UI cases (TC-34+, agree numbers with B: A uses TC-34…TC-39, B uses TC-40…TC-49).
- **Done when:** section written, numbers agreed with B.

### Later (after D4, not part of this assignment) · Admin page
- **Do (when the team decides to build it):** `src/app/admin/` with `RequireAuth role="admin"`: stats cards
  (`GET /admin/stats`), a searchable user table (`GET /admin/users`) with "Log out" and "Delete" (confirmation dialog)
  per row, an "Add advisor" form (`POST /admin/users`) and the audit log (`GET /admin/audit`). The backend is ready –
  see "Admin" in API_CONTRACT.md. Not needed for Assignment 4.
