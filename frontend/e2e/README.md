# End-to-end tests (Playwright)

**The backend must already be running on http://localhost:8000** (`cd backend && uv run uvicorn app.main:app --reload`).
The frontend dev server is started automatically (or reused if it is already running).

```bash
npx playwright install chromium   # once
npm run e2e                        # chromium (flows + axe), mobile (Pixel 7), iphone (iPhone 13)
npx playwright test --project=chromium
```

CI runs these tests in the `e2e` job of `.github/workflows/frontend-tests.yml` (backend on SQLite); it is not a required check.

## What is covered

| File                  | What it checks                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `smoke.spec.ts`       | `/` redirects a logged-out visitor to `/login`                                                                                                             |
| `auth-upload.spec.ts` | register → upload → search → log out; wrong password; duplicate email; field errors; broken/`.txt` upload; empty catalogue; expired token on a public page |
| `mobile.spec.ts`      | TC-32: no sideways scroll, tappable tabs (≥ 44 px) and reachable buttons on `/login`, `/register`, `/upload`, `/courses`                                   |
| `calendar.spec.ts`    | calendar subscription link: make it, read the feed without logging in, stop sharing                                                                        |
| `a11y.spec.ts`        | axe: zero serious/critical violations on the same pages                                                                                                    |

The `iphone` project emulates an iPhone 13 (390 px, closest to the 393 px design) **in Chromium**, so only one browser has to be installed.
Each test creates its own fake student through the API (`helpers.ts`), so tests do not depend on each other. Use fake data only.
