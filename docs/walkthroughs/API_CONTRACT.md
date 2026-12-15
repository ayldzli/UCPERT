# UCPERT API contract (backend v0.4 – D4)

All examples below are **real responses** captured from the backend with the sample curriculum.
The live, always-current version is the OpenAPI page at `http://localhost:8000/docs`.

## Basics

| Item | Value |
|---|---|
| Base URL (local) | `http://localhost:8000` (frontend reads it from `NEXT_PUBLIC_API_URL`) |
| Auth | `Authorization: Bearer <access_token>` on every endpoint except `/auth/register`, `/auth/login`, `/health`, `/health/ready` |
| Health | `GET /health` → `{"status":"ok"}` (process up) · `GET /health/ready` → `{"status":"ready","database":"ok"}` or **503** `{"status":"not ready","database":"unreachable"}` |
| Body format | JSON, except curriculum upload (multipart form, field name `file`) |
| Times | `"HH:MM"` 24-hour strings, e.g. `"09:00"`, `"14:15"` |
| Days | `"MON" "TUE" "WED" "THU" "FRI" "SAT" "SUN"` |
| Roles | `student` (default), `advisor` or `admin`. Student endpoints return **403** for advisors/admins and vice versa; `/admin/*` is admin-only |

### Error shape (every 4xx/5xx)

```json
{ "error": "Human-readable message to show the user.",
  "details": [ { "field": "email", "message": "Enter a valid email address." } ] }
```

- `details` is optional. Usually a list of `{field, message}`.
- **503** `"The server is busy right now. Please try again in a moment."` with `Retry-After: 2` when every database
  connection is in use – show it and let the user retry (do not log them out).
- Every response has an `X-Request-ID` header. An unexpected server error answers
  `500 { "error": "Something went wrong on our side. Please try again.", "request_id": "…" }` – show the error and,
  small, the request id ("Error code: …") so the team can find it in the server log. The frontend may send its own
  `X-Request-ID` (letters, digits, `-`, max 64) and it is kept.
- Wrong types, out-of-range ids or missing JSON fields give `"error": "Some fields are missing or invalid."` with
  one `details` entry per field.
- **Exception:** the 409 "section overlaps" error has `details` as an **object** `{conflicts: [...], alternatives: [...]}` (see below).
- Show `error` to the user; use `details[].field` to put messages next to form inputs.

| Status | Meaning in UCPERT | Frontend should |
|---|---|---|
| 400 | Missing/invalid input | Show field messages |
| 401 | Not logged in / session ended | Clear token, go to `/login` |
| 403 | Logged in but not allowed (other student's plan, wrong role) | Show error, don't retry |
| 404 | Not found (no curriculum uploaded yet, unknown section, …) | Show error; for "No curriculum uploaded yet" link to `/upload` |
| 409 | Business rule conflict (duplicate, overlapping section, email taken) | Show error; for overlap open the conflict dialog |
| 429 | Too many failed logins | Show error; retry after the `Retry-After` header's seconds |
| 415 | Unsupported upload type | Show error |
| 503 | Database problem | Show "try again" |

---

## Auth

### `POST /auth/register` → 201
```json
// request
{ "email": "ece@std.yildiz.edu.tr", "password": "Secret123!", "full_name": "Ece Yilmaz",
  "role": "student", "student_number": "21011001", "department": "Computer Engineering" }
// response 201
{ "id": 1, "email": "ece@std.yildiz.edu.tr", "full_name": "Ece Yilmaz", "role": "student",
  "student_number": "21011001", "department": "Computer Engineering" }
```
`role`, `student_number`, `department` are optional. Password ≥ 8 chars and not one of the most common passwords
(`"password"`, `"12345678"`, … → `"This password is too common. Choose one that is harder to guess."`). Email is lower-cased.
**Advisors:** `"role": "advisor"` also needs `"advisor_code"` (the department's code, server setting
`ADVISOR_REGISTRATION_CODE`), otherwise **403** with `details[0].field == "advisor_code"`. The register page should
offer student accounts only; demo advisors are created with `backend/scripts/create_advisor.py`.
Errors: **400** (field list, e.g. below), **403** (advisor without a valid code), **409** `"An account with this email already exists."`
```json
{ "error": "Registration details are invalid.",
  "details": [ { "field": "email", "message": "Enter a valid email address." },
               { "field": "password", "message": "Password must be at least 8 characters." } ] }
```

### `POST /auth/login` → 200
```json
// request
{ "email": "ece@std.yildiz.edu.tr", "password": "Secret123!" }
// response
{ "access_token": "RRgnc3ny9NRLEPYPBuxQ9HVnUKTMis4JaiUsM9OniLg", "token_type": "bearer" }
```
Errors: **401** `{ "error": "Incorrect email or password." }` (same message for unknown email).
**429** after 5 failed attempts for the same email from the same IP within 60 s:
`{ "error": "Too many failed login attempts. Try again in a minute." }` with a `Retry-After: <seconds>` header.
While blocked, even the correct password gets 429; a successful login resets the count. Show the message and
disable the Log in button for `Retry-After` seconds.
Tokens expire after 12 hours.

### `GET /auth/me` → 200
Returns the same user object as register. **401** `{ "error": "Authentication required." }` without/invalid token.

### `POST /auth/logout` → 204
No body. The token stops working immediately.

### `POST /auth/password` → 200 – change my password (beyond the SRS)
```json
// request
{ "current_password": "Secret123!", "new_password": "New-Secret-456" }
// response
{ "message": "Password changed.", "other_sessions_ended": 1 }
```
Ends every **other** session (other devices are logged out); the current token keeps working.
**403** wrong current password (`details[0].field == "current_password"`, user stays logged in) · **400** new
password shorter than 8 characters, too common or the same as before (`field: "new_password"`) · **429** after 5 wrong current
passwords in a minute · **401** not logged in.

### `DELETE /auth/me` → 204 – delete my account (beyond the SRS)
```json
// request (JSON body on a DELETE – fetch supports it)
{ "password": "Secret123!" }
```
Permanently deletes the logged-in account and **everything it owns**: curricula, courses, completed courses, plans,
share links (and, for an advisor, the links shared with them) and all sessions. Cannot be undone.
- **403** wrong password – `details: [{ "field": "password", "message": "Enter your current password to confirm." }]`;
  nothing is deleted and the user stays logged in (403, not 401).
- **429** after 5 wrong passwords in a minute (same limit and `Retry-After` header as login).
- **400** password missing · **401** not logged in.
After 204: clear the token and go to `/login` (or `/`). The email can be registered again.

---

## Curriculum

### `POST /curriculum/upload` → 201 (multipart, field `file`)
```json
{ "upload_id": 3, "status": "active", "format": "JSON", "program": "Computer Engineering (B.Sc.)",
  "course_count": 12, "completed_course_count": 3, "message": "Curriculum validated and ready to use." }
```
Accepted: `.json`, `.pdf`, `.xlsx` (Excel – layout in `docs/curriculum_template.xlsx`). Max 5 MB. `format` in the
response is `"JSON"`, `"PDF"` or `"XLSX"`. For Excel files, `details[].field` names the spreadsheet row and column,
e.g. `"Row 7, Meetings"` (or `"Completed sheet row 3"`), so show it as-is.
A failed upload **keeps the previous curriculum active**. Text fields must be text and `is_elective` must be
`true`/`false` (else a 400 field error); a course listed twice in `completed_courses` keeps its best grade.
```json
// 400 – invalid content
{ "error": "The curriculum is missing required data.",
  "details": [ { "field": "courses[0].title", "message": "Course title is required." } ] }
// 415 – wrong type
{ "error": "Unsupported file type. Please upload a .json, .pdf or .xlsx curriculum file.",
  "details": [ { "field": "file", "message": "'plan.docx' is not JSON, PDF or Excel (.xlsx)." } ] }
```

### `GET /curriculum/active` → 200
```json
{ "upload_id": 3, "filename": "c.json", "format": "JSON", "program": "Computer Engineering (B.Sc.)",
  "status": "active", "course_count": 12 }
```
**404** `"No curriculum uploaded yet. Upload a JSON, PDF or Excel (.xlsx) curriculum first."`

---

### Department curricula (beyond the SRS) – choose instead of upload
Students can pick a curriculum an admin has shared instead of uploading a file. Selecting **copies** it into the
student's own active curriculum (exactly like an upload), so search, plans, conflicts and prerequisites work the same.

**`GET /catalogs`** (any logged-in user) → 200, sorted by university, department, newest term first:
```json
[ { "id": 2, "university": "Yıldız Teknik Üniversitesi", "department": "Bilgisayar Mühendisliği",
    "term": "2026-2027 Bahar", "program": "Bilgisayar Mühendisliği Lisans Programı (%30 İngilizce)",
    "course_count": 240, "source": "Courses, credits and prerequisites: bologna.yildiz.edu.tr … times are made up …",
    "updated_at": "2026-12-15T15:20:00Z" } ]
```
**`POST /curriculum/select`** `{ "catalog_id": 2 }` (student) → **201**, same fields as an upload plus `catalog`:
`{ "upload_id", "status": "active", "format": "CATALOG", "program", "course_count", "completed_course_count",
"catalog": { …the item above…, "removed": false, "update_available": false }, "message" }`.
The previous curriculum is superseded (plans built on it are flagged `outdated`, as after an upload). Completed
courses are **kept**. **404** unknown id · **403** not a student.

**`GET /curriculum/active`** now also returns `"catalog"`: `null` for an uploaded file, otherwise the department
curriculum with `"update_available": true` when the admin replaced it after the student selected it (select it again
to get the new version), or `{ "id": null, "removed": true, "update_available": false }` if it was deleted (the
student's copy keeps working).

### Completed courses (beyond the SRS) – typed in on the Curriculum page
**`GET /curriculum/completed`** (student) → 200
```json
{ "items": [ { "code": "CS101", "grade": "BB", "title": "Introduction to Programming" },
             { "code": "MATH121", "grade": "CC", "title": null } ],
  "grades": ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"] }
```
Sorted by code; `title` comes from the active curriculum (`null` when the course is not in it). `grades` is the
list for the grade picker, best first.

**`PUT /curriculum/completed`** `{ "courses": [ { "code": "cs 101", "grade": "bb" } ] }` (student) → 200, same
shape as GET. Replaces the **whole** list (send every row; `[]` clears it). Codes are upper-cased with spaces
removed. **400** with one entry per bad row: `courses[1].code` "CS101 is listed twice." · `courses[2].code` "Use a
course code like CS101 or BLM1011." · `courses[2].grade` "Choose a letter grade from AA to FF." – nothing is saved
then. Max 300 rows. Uploading a file still merges the file's `completed_courses` into this list.

## Courses

### `GET /courses?q=&electives_only=&limit=&offset=` → 200
`q` matches code (spaces ignored, `"CS 20"` finds CS201) or title, case-insensitive. `limit` 1–200 (default 50).
```json
{ "total": 1,
  "items": [
    { "id": 5, "code": "PSY101", "title": "Introduction to Psychology", "credits": 3,
      "is_elective": true, "category": "social", "prerequisites": [],
      "sections": [
        { "id": 6, "section": "01", "instructor": null, "available_seats": 20,
          "meetings": [ { "day": "TUE", "start": "10:30", "end": "11:45", "location": null },
                        { "day": "THU", "start": "10:30", "end": "11:45", "location": null } ],
          "time_unavailable": false },
        { "id": 7, "section": "02", "instructor": null, "available_seats": 14,
          "meetings": [ { "day": "MON", "start": "12:00", "end": "12:50", "location": null },
                        { "day": "WED", "start": "12:00", "end": "12:50", "location": null },
                        { "day": "FRI", "start": "12:00", "end": "12:50", "location": null } ],
          "time_unavailable": false } ] } ] }
```
- No matches: `{ "total": 0, "items": [], "message": "No courses match 'astrophysics'." }`
- `prerequisites`: `[ { "code": "CS101", "min_grade": "DD" } ]`
- `time_unavailable: true` (and `meetings: []`) → show "Time not published", never treat as conflict-free.
- `available_seats: 0` → section is full. `null` → unknown.
- **The id you add to a plan is the section `id`** (e.g. `6`), not the course id.
- **404** if no curriculum uploaded.

---

## Plans

Plan `status` values (SDD state machine SM-1): `empty`, `valid_draft`, `has_conflicts`, `shared`, `reviewed`.

### `GET /plans` → 200
```json
[ { "id": 1, "semester": "Fall 2026", "status": "reviewed", "course_count": 4,
    "advisor_comment": "Looks good, swap PSY101 to section 02.", "outdated": false } ]
```
Newest first. Empty list if the student has no plans. `advisor_comment` is `null` until an advisor reviews the plan.
`outdated: true` means the plan still holds sections from a curriculum the student has since replaced.

### `POST /plans` → 201
```json
// request
{ "semester": "Fall 2026" }
// response
{ "id": 1, "semester": "Fall 2026", "status": "empty" }
```
**400** if `semester` missing or blank. **409** `"You already have a plan called Fall 2026."` (`details[0].field ==
"semester"`) – one plan per semester name, compared case-insensitively.

### `PATCH /plans/{id}` → 200 – rename (beyond the SRS)
Request `{ "semester": "Spring 2027" }` → `{ "id": 1, "semester": "Spring 2027", "status": "valid_draft" }`.
Courses, status and share links stay. **400** blank or longer than 30 characters · **409** another of your plans
already has that name · **403** not your plan · **404**.

### `DELETE /plans/{id}` → 204 – delete (beyond the SRS)
Deletes the plan with its courses and share links (advisors lose access). Cannot be undone – ask for confirmation.
The curriculum is not touched. **403** not your plan · **404**.

### `GET /plans/{id}/calendar.ics?start=&weeks=` → 200 – calendar file (beyond the SRS)
Downloads the plan as an iCalendar file (`text/calendar`, `Content-Disposition: attachment; filename="ucpert-fall-2026.ics"`)
that Google Calendar, Apple Calendar and Outlook can import. Each class meeting is a weekly event in Turkish time
(Europe/Istanbul). `start` = first day of classes (`YYYY-MM-DD`, default next Monday), `weeks` = 1–30 (default 14).
Conflicting classes carry a warning in their description; sections without published times are listed in the
calendar description instead of as events. Use it as a link: `<a href="…/calendar.ics" download>` needs the token, so
fetch it with `Authorization` and save the blob. **400** bad `start`/`weeks` · **403** not your plan · **404**.

### `GET /plans/{id}` → 200 – the weekly timetable
```json
{ "plan_id": 1, "semester": "Fall 2026", "status": "has_conflicts", "total_credits": 13, "course_count": 4,
  "days": {
    "MON": [],
    "TUE": [
      { "section_id": 5, "course": "MATH221", "title": "Calculus II", "section": "01",
        "start": "10:00", "end": "11:00", "location": null, "conflict": true },
      { "section_id": 6, "course": "PSY101", "title": "Introduction to Psychology", "section": "01",
        "start": "10:30", "end": "11:45", "location": null, "conflict": true } ],
    "WED": [
      { "section_id": 9, "course": "CS341", "title": "Introduction to Machine Learning", "section": "01",
        "start": "14:00", "end": "16:50", "location": null, "conflict": false } ],
    "THU": [ /* same two MATH221 / PSY101 blocks */ ],
    "FRI": [] },
  "time_unavailable": [ "HIST120-01" ],
  "advisor_comment": null,
  "outdated_section_ids": [] }
```
- `days` always has `MON`–`FRI`; `SAT`/`SUN` appear only if a class meets then. Blocks are sorted by `start`.
- One block per meeting, so a course meeting 3 days appears 3 times.
- `conflict: true` → draw it red **and** with a text/icon marker (not colour alone).
- `time_unavailable` lists sections without times (show them under the grid).
- `advisor_comment`: the advisor's review text once the plan is `reviewed` (else `null`) – show it on the plan.
- `outdated_section_ids` (each block also has `outdated: true/false`): sections from a replaced curriculum. When the
  list is not empty the body also has `"message"` – show it and offer Remove; the course can then be added again.
- **403** another student's plan, **404** unknown plan.

### `POST /plans/{id}/sections` → 201
```json
// request
{ "section_id": 6, "force": false }
// response 201
{ "plan": { /* same timetable object as GET /plans/{id} */ }, "conflicts": [] }
```
If `force: true` and it overlaps, it is added anyway: status becomes `has_conflicts` and `conflicts` lists the overlaps.

**409 – overlaps (only when `force` is false). Nothing was added.**
```json
{ "error": "This section overlaps with your plan.",
  "details": {
    "conflicts": [
      { "section_a": { "id": 6, "course": "PSY101", "section": "01" },
        "section_b": { "id": 5, "course": "MATH221", "section": "01" },
        "day": "TUE", "overlap_start": "10:30", "overlap_end": "11:00",
        "message": "PSY101 and MATH221 overlap on TUE 10:30–11:00." },
      { "...": "THU entry, same shape" } ],
    "alternatives": [
      { "section_id": 7, "course": "PSY101", "section": "02", "available_seats": 14,
        "meetings": [ { "day": "MON", "start": "12:00", "end": "12:50" },
                      { "day": "WED", "start": "12:00", "end": "12:50" },
                      { "day": "FRI", "start": "12:00", "end": "12:50" } ] } ] } }
```
Other errors – **409 with no `details`**:
- `"PSY101-01 is already in your plan."` (same section twice)
- `"PSY101 is already in your plan as section 01. Remove it first to switch sections."` (other section of same course)
- **404** unknown section / section not in your curriculum, **403** not your plan.

**Switching section** = `DELETE` the old section, then `POST` the new one.

### `DELETE /plans/{id}/sections/{section_id}` → 204
No body. Re-fetch `GET /plans/{id}` afterwards. **404** if that section is not in the plan.

### `GET /plans/{id}/conflicts` → 200
```json
{ "plan_id": 1, "conflict_free": false,
  "conflicts": [ { "section_a": {"id":5,"course":"MATH221","section":"01"},
                   "section_b": {"id":6,"course":"PSY101","section":"01"},
                   "day": "TUE", "overlap_start": "10:30", "overlap_end": "11:00",
                   "message": "MATH221 and PSY101 overlap on TUE 10:30–11:00." } ],
  "time_unavailable": [ { "section_id": 13, "course": "HIST120", "section": "01",
                          "message": "HIST120-01 has no meeting times; it cannot be checked for conflicts." } ] }
```
`conflict_free` is **false** if there are conflicts **or** any section has no times.

### `GET /plans/{id}/sections/{section_id}/alternatives` → 200
```json
{ "section_id": 6,
  "alternatives": [ { "section_id": 7, "course": "PSY101", "section": "02", "available_seats": 14,
                      "meetings": [ { "day": "MON", "start": "12:00", "end": "12:50" } ] } ] }
```
None: `{ "section_id": 3, "alternatives": [], "message": "No other section of CS201 fits your current plan." }`
**409** if the section comes from a replaced curriculum (`outdated`): show the error; the fix is Remove + add again.

### `GET /plans/{id}/prerequisites` → 200
```json
{ "plan_id": 1, "all_met": false,
  "warnings": [
    { "course": "CS341", "requires": "CS201", "min_grade": "DD", "reason": "not_taken", "actual_grade": null,
      "message": "CS341 requires CS201, which you have not completed." } ] }
```
`reason`: `not_taken` or `grade_too_low` (then `actual_grade` is set, e.g. `"DD"`).

---

## Recommendations

### `GET /recommendations/electives?plan_id=&interests=&limit=` → 200
`interests`: comma-separated categories (`ai,software,social,arts`). `plan_id` optional – with it, only electives that fit the timetable are suggested. `limit` 1–20 (default 5).
```json
{ "available": true,
  "suggestions": [
    { "code": "CS318", "title": "Logic Programming", "category": "ai", "credits": 3, "score": 6,
      "reasons": [ "Matches your interest in ai.", "Builds on a course you have completed.",
                   "Fits your current timetable." ],
      "fitting_sections": [ "01" ], "fitting_section_ids": [ 10 ] } ] }
```
- No electives in curriculum: `{ "available": false, "message": "No elective courses are defined in your curriculum.", "suggestions": [] }`
- `fitting_sections` holds section **codes** (for display); `fitting_section_ids` holds the matching section **ids**
  in the same order – post one to `POST /plans/{id}/sections` to add the elective.

---

## Sharing with an advisor (FB stretch)

| Endpoint | Who | Result |
|---|---|---|
| `POST /plans/{id}/share` `{ "advisor_email": "hoca@yildiz.edu.tr" }` | student | **201** `{ "share_token": "…", "advisor": "hoca@yildiz.edu.tr", "status": "shared" }`; 400 empty plan; 404 unknown advisor |
| `GET /plans/{id}/shares` | student | 200 `[ { "share_token": "…", "advisor": "hoca@yildiz.edu.tr", "advisor_name": "Dr. Aydin", "shared_at": "2026-12-15T09:30:00" } ]` – active links only |
| `DELETE /plans/{id}/share/{token}` | student | 204 |
| `GET /shared` | advisor | 200 – the advisor's inbox, newest first: `[ { "share_token": "…", "plan_id": 1, "semester": "Fall 2026", "status": "shared", "student": {"name","student_number"}, "shared_at": "…" } ]` |
| `GET /shared/{token}` | advisor | 200 `{ "student": {"name","student_number"}, "timetable": {…}, "conflicts": {…}, "prerequisite_warnings": [ … ] }`; 403 not shared with you; 404 revoked |
| `POST /shared/{token}/review` `{ "comment": "…" }` | advisor | 200 `{ "plan_id": 1, "status": "reviewed" }` |

---

## Admin (beyond the SRS – backend ready, frontend page later)

Admin accounts cannot register: they are created on the server with
`uv run python scripts/create_admin.py admin@yildiz.edu.tr "UCPERT Admin"`. Every `/admin` endpoint answers **401**
without login and **403** `"This action is only available to administrators."` for students and advisors.

| Endpoint | Result |
|---|---|
| `GET /admin/stats` | `{ "users": {"total": 63, "student": 60, "advisor": 2, "admin": 1}, "curriculum_uploads": {"active": 60, "failed": 3, "superseded": 4}, "plans": {"valid_draft": 10, "has_conflicts": 50}, "active_share_links": 5 }` |
| `GET /admin/users?role=&q=&limit=&offset=` | `{ "total": 63, "items": [ { "id", "email", "full_name", "role", "student_number", "department", "created_at", "plan_count", "upload_count" } ] }` – `q` searches email, name and student number; `role` is `student`/`advisor`/`admin` |
| `GET /admin/users/{id}` | the same object plus `"plans": [ {"id","semester","status"} ]` and `"active_sessions"`; **404** unknown |
| `POST /admin/users` `{ "email", "password", "full_name", "role": "advisor" \| "student", "student_number"?, "department"? }` | **201** the new user (no advisor code needed); **400** fields / `role: "admin"`; **409** email taken |
| `DELETE /admin/users/{id}` | **204** deletes the account with all its data (like `DELETE /auth/me`); **403** yourself or another admin; **404** |
| `POST /admin/users/{id}/logout` | **200** `{ "ended_sessions": 2 }` – ends all their sessions, account stays; **403** yourself or another admin |
| `GET /admin/audit?limit=&offset=` | `{ "total": 4, "items": [ { "id", "admin", "action": "create_user" \| "delete_user" \| "logout_user", "target", "details", "at" } ] }` newest first |

Every change (create, delete, force logout) writes an audit row in the same transaction; refused or failed attempts
write none. The audit log is kept even when the admin or the target account is deleted.

---

### Department curricula (admin)
| Endpoint | Body | Response |
|---|---|---|
| `GET /admin/catalogs` | – | 200 list like `GET /catalogs` plus `students` (how many use it now) |
| `POST /admin/catalogs` | multipart: `file` (JSON/PDF/Excel curriculum), `university`, `department`, `term`, `source` (optional) | **201** item + `"removed": {"instructors": n, "completed_courses": n}`; **400** field errors (details or file, same as an upload); **409** same university + department + term (case-insensitive) |
| `PUT /admin/catalogs/{id}` | multipart: `file`, `source` (optional) | 200 item; students who selected it see `update_available` |
| `DELETE /admin/catalogs/{id}` | – | **204**; students keep their copies |

Shared curricula never store instructor names (personal data) or completed courses – both are dropped from the
uploaded file and counted in `removed`. Every change is in `GET /admin/audit` (`create_catalog`, `replace_catalog`,
`delete_catalog`). Load the shipped ones (made-up sample + YTU Bilgisayar Mühendisliği spring) with
`cd backend && uv run python scripts/load_catalogs.py`.

## Quick demo data

Fastest way to get a logged-in student with a ready plan (SQLite, wipes the local dev database):
```bash
cd backend
uv run python performance/seed_perf_data.py 3
# users student000@std.yildiz.edu.tr … student002@…, password LoadTest123!
# student000 owns plan id 1 with 6 courses and a MATH221/PSY101 conflict
uv run uvicorn app.main:app --reload
```
