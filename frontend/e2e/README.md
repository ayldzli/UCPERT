# End-to-end tests (Playwright)

**The backend must already be running on http://localhost:8000** (`cd backend && uv run uvicorn app.main:app --reload`).
The frontend dev server is started automatically (or reused if it is already running).

```bash
npx playwright install chromium   # once
npm run e2e                        # all projects (desktop Chrome + Pixel 7)
npx playwright test --project=chromium
```

Playwright is not part of the CI workflow yet because it needs the backend.
