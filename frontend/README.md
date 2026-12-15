# UCPERT frontend (Next.js)

Next.js (App Router) + TypeScript + Tailwind CSS. Mobile-first: every screen is designed for a 393 px phone first
and must look like `docs/design_idea.pdf`.

## Run it

```bash
cd frontend
npm install
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000 (created in Frontend A Step 7)
npm run dev                      # http://localhost:3000
```

The backend must be running too (`cd backend && uv run uvicorn app.main:app --reload`, see `backend/README.md`).
Demo data for the planner: `cd backend && uv run python performance/seed_perf_data.py 3`.

## Checks before every commit

```bash
npm run lint          # ESLint (must be clean – CI runs it)
npm run typecheck     # tsc --noEmit        (script added in Frontend A Step 6)
npm run format:check  # Prettier            (Frontend A Step 6)
npm run test          # Vitest + React Testing Library (Frontend A Step 12)
npm run test:e2e      # Playwright          (Frontend A Step 13)
```

## Where to look

- Task plan: `docs/walkthroughs/FRONTEND_A.md` (setup, auth, upload, catalogue) and `FRONTEND_B.md` (planner).
- API: `docs/walkthroughs/API_CONTRACT.md` – the only source for request/response shapes; all calls go through
  `src/lib/api.ts`.
- Design rules: "Design rules" in `docs/walkthroughs/README.md`.
