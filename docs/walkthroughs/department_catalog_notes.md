# Department curricula – design notes (beyond the SRS, after D4)

Branch `feature/department-catalog`. Not part of D4: merge into `dev` only after D4 is submitted and tagged.
These notes are the input for the next SDD revision.

## Problem
A student had to upload their own curriculum file (JSON/PDF/Excel) containing every course, section and time.
Real students do not have such a file, so they would type it in by hand.

## Design: copy-on-select
- An **admin** uploads a department's curriculum once (`POST /admin/catalogs`), same formats and validation as a
  student upload. Stored as validated JSON in `catalog_curricula` (university, department, term, source, version).
- A **student** picks university → department → term on the Curriculum page (`GET /catalogs`) and selects it
  (`POST /curriculum/select`). The curriculum is **copied** into the student's own active curriculum, exactly like an
  upload. Search, planner, conflicts, alternatives, prerequisites, electives and "outdated" plans are unchanged.
- `catalog_selections` links the copy to the catalog and the version it came from, so `GET /curriculum/active` can
  say "a newer version is available" after the admin replaces the file. Students switch when they choose to.
- **Completed courses belong to the student**, not to a curriculum: selecting keeps them; they are typed in on the
  Curriculum page (`GET`/`PUT /curriculum/completed`); an uploaded file still merges its `completed_courses`.
- Only **new tables** – existing databases need no migration (the app uses `create_all`, no Alembic).

Why copy instead of linking every student to one shared course table: the rest of the system (and its 380+ tests)
keeps working unchanged, a replaced or deleted department curriculum never breaks a student's plans, and the
change stays small enough to review. Cost: one copy per student (~250 courses) – fine at department scale.

## Privacy and sources (KVKK, FSEK)
- Shared curricula store **course facts only**. Instructor names (personal data) and completed-course grades in an
  uploaded file are dropped and counted in the response (`removed`).
- `docs/catalogs/ytu-bilgisayar-muhendisligi-2026-2027-bahar.json`: course codes, names, hours, credits, elective
  pools and prerequisites from YTU's public Bologna page (program 550, read 15 Dec 2026). Course descriptions were
  not copied. **Sections, days, times and seats are made up** (`backend/scripts/make_ytu_catalog.py`, fixed seed):
  YTU publishes them per term in its student system behind a login. Every catalog shows its `source` to students.
- For anything beyond one department for testing, ask the university (Bologna office) for permission or an export
  instead of copying many catalogs.

## Not done yet
- Real section times per term (needs the university's timetable export).
- Admin UI for users, stats and the audit log (API exists).
- Prerequisites for elective-pool courses (the program page lists none; each course page would have to be checked).
