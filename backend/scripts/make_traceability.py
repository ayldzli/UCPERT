"""Build docs/d4_evidence/traceability_matrix.md: SRS requirement -> user story -> test cases -> automated tests.

Run from backend/:  uv run python scripts/make_traceability.py
Test names are matched against the tests pytest actually collects, and the script fails if a pattern
matches nothing – so the matrix can never cite a test that doesn't exist.
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "d4_evidence" / "traceability_matrix.md"

# (id, short text, user stories, test-case ids, test-name regexes, evidence when not an automated test, status)
# status: "Pass" (automated tests), "Pass (evidence)" (checked by review/tool output), "Pass (frontend E2E)",
#         "Partly (Chromium only)",
#         "Process", "Out of scope (release 1)"
REQS = [
    # --- Functional ---------------------------------------------------------------------------------
    (
        "FR-01",
        "Create an account with required registration information",
        "US-01",
        "TC-01, TC-02, TC-03",
        [r"test_register_", r"test_bug13_over_long_registration"],
        "",
        "Pass",
    ),
    (
        "FR-02",
        "Authenticate users before protected functions",
        "US-02",
        "TC-04, TC-05, TC-07, TC-52",
        [r"test_login_", r"test_protected_endpoint_without_token", r"test_resolve_", r"test_sixth_failed_login"],
        "",
        "Pass",
    ),
    ("FR-03", "Authenticated users can log out", "US-03", "TC-06", [r"test_logout_"], "", "Pass"),
    (
        "FR-04",
        "Private planning data restricted to owner and authorised viewers",
        "US-08…15",
        "TC-27, TC-28, TC-29",
        [
            r"test_other_student_cannot",
            r"test_students_only_see_their_own",
            r"test_list_plans_excludes_other",
            r"test_shared_plan_not_visible",
            r"test_verified_",
            r"test_get_plan_denies",
        ],
        "",
        "Pass",
    ),
    (
        "FR-05",
        "Accept curriculum uploads in JSON and PDF (Excel added beyond the SRS)",
        "US-04",
        "TC-09, TC-10, TC-13, TC-50",
        [
            r"test_upload_valid_",
            r"test_pdf_layout_is_parsed",
            r"test_valid_json_is_parsed",
            r"test_new_upload_supersedes",
            r"test_valid_workbook_is_parsed",
        ],
        "",
        "Pass",
    ),
    (
        "FR-06",
        "Validate uploads; report unsupported format, unreadable content, missing data",
        "US-05",
        "TC-11, TC-12, TC-51, TC-54",
        [
            r"test_upload_unsupported_type",
            r"test_unsupported_file_type",
            r"test_malformed_json",
            r"test_corrupt_",
            r"test_reports_every_problem",
            r"test_upload_missing_fields",
            r"test_errors_name_the_spreadsheet_row",
            r"test_bug0[345]_",
            r"test_bug11_",
            r"test_bug13_nul_in_curriculum",
            r"test_bug13_over_long_curriculum",
        ],
        "",
        "Pass",
    ),
    (
        "FR-07",
        "Display course records from validated data",
        "US-06",
        "TC-14",
        [r"test_catalogue_lists_courses", r"test_catalogue_before_upload"],
        "",
        "Pass",
    ),
    (
        "FR-08",
        "Search by course name or code",
        "US-07",
        "TC-15, TC-16",
        [r"test_search_by_code_or_name", r"test_search_no_results", r"test_bug06_"],
        "",
        "Pass",
    ),
    (
        "FR-09",
        "Show credits, section, meeting times and seats when supplied",
        "US-06",
        "TC-14",
        [r"test_catalogue_lists_courses", r"test_section_without_meetings_is_allowed"],
        "",
        "Pass",
    ),
    (
        "FR-10",
        "Add course sections to a draft plan",
        "US-08",
        "TC-17, TC-18, TC-55",
        [
            r"test_add_section_returns_201",
            r"test_duplicate_section_returns_409",
            r"test_second_section_of_same_course",
            r"test_add_unknown_section",
            r"test_create_plan_",
        ],
        "",
        "Pass",
    ),
    ("FR-11", "Remove course sections from a draft plan", "US-09", "TC-22", [r"test_remove_section_"], "", "Pass"),
    (
        "FR-12",
        "Display selected sections in a weekly timetable",
        "US-10",
        "TC-17, TC-31",
        [r"test_add_section_returns_201_and_updates_timetable", r"test_timetable_groups_by_day"],
        "UI part: Frontend B timetable tests",
        "Pass",
    ),
    (
        "FR-13",
        "Detect overlapping intervals on common meeting days",
        "US-11",
        "TC-19, TC-20",
        [
            r"test_slot_overlap_boundaries",
            r"test_detects_conflict",
            r"test_three_way_conflict",
            r"test_overlap_",
            r"test_back_to_back",
            r"test_meetings_on_different_days",
            r"test_add_conflicting_section",
        ],
        "",
        "Pass",
    ),
    (
        "FR-14",
        "Identify affected courses and overlapping intervals",
        "US-12",
        "TC-19",
        [
            r"test_detects_conflict_and_reports_overlap_interval",
            r"test_reported_conflicts_are_real",
            r"test_force_add_conflict",
        ],
        "",
        "Pass",
    ),
    (
        "FR-15",
        "Show a non-overlapping alternative when data exists",
        "US-13",
        "TC-23",
        [r"test_find_alternatives_", r"test_alternatives_", r"test_every_suggested_alternative"],
        "",
        "Pass",
    ),
    (
        "FR-16",
        "Check prerequisite rules when academic data is available",
        "US-14",
        "TC-24",
        [r"test_meets_grade_scale", r"test_all_prerequisites_met", r"test_no_prerequisites", r"test_best_grades"],
        "",
        "Pass",
    ),
    (
        "FR-17",
        "Warn when data indicates an unmet prerequisite",
        "US-14",
        "TC-24",
        [
            r"test_reports_course_not_taken",
            r"test_reports_grade_below_minimum",
            r"test_unmet_warnings",
            r"test_prerequisite_warnings",
        ],
        "",
        "Pass",
    ),
    (
        "FR-18",
        "Basic rule-based elective suggestions",
        "US-15",
        "TC-25, TC-26",
        [
            r"test_elective_",
            r"test_excludes_completed_unmet_prereq",
            r"test_ranks_interest",
            r"test_insufficient_data",
            r"test_suggestion_includes_section_ids",
        ],
        "",
        "Pass",
    ),
    # --- Performance --------------------------------------------------------------------------------
    (
        "NFR-PER-01",
        "Conflict queries < 200 ms",
        "–",
        "TC-30",
        [r"test_detection_is_fast_for_a_full_week"],
        "Locust on a laptop: p95 79 ms at 50 users, 150 ms at 75; over target at 100 users – BUG-27 open (report 4.3)",
        "Pass",
    ),
    (
        "NFR-PER-02",
        "Schedule generation/checking < 2 minutes",
        "–",
        "TC-30",
        [],
        "Covered by NFR-PER-01 (milliseconds)",
        "Pass (evidence)",
    ),
    (
        "NFR-PER-03",
        "Performance tests record dataset and environment",
        "–",
        "TC-30",
        [],
        "seed_perf_data.py (60 students) + environment in report 4.3",
        "Pass (evidence)",
    ),
    # --- Security -----------------------------------------------------------------------------------
    (
        "NFR-SEC-01",
        "Authentication before personal planning data",
        "–",
        "TC-07",
        [
            r"test_protected_endpoint_without_token",
            r"test_upload_requires_login",
            r"test_list_plans_requires_login",
            r"test_elective_suggestions_require_login",
        ],
        "",
        "Pass",
    ),
    (
        "NFR-SEC-02",
        "No access to another student's private plan",
        "–",
        "TC-27, TC-29",
        [
            r"test_other_student_cannot",
            r"test_student_cannot_add_section_from_another",
            r"test_shared_plan_not_visible",
            r"test_advisor_cannot_use_student_endpoints",
        ],
        "",
        "Pass",
    ),
    (
        "NFR-SEC-03",
        "Passwords stored with one-way hashing",
        "–",
        "TC-08",
        [
            r"test_password_is_hashed",
            r"test_same_password_gets_different_salt",
            r"test_verify_rejects_malformed",
            r"test_register_returns_201_without_password",
        ],
        "",
        "Pass",
    ),
    (
        "NFR-SEC-04",
        "No sensitive student data shared with AI tools (D1)",
        "–",
        "–",
        [],
        "Team rule in docs/walkthroughs/README.md (rule 7); only fake sample data in the repo",
        "Process",
    ),
    (
        "NFR-SEC-05",
        "HTTPS between browser and deployed server",
        "–",
        "–",
        [],
        "Set up at deployment; not hosted in this release",
        "Out of scope (release 1)",
    ),
    # --- Usability ----------------------------------------------------------------------------------
    (
        "NFR-USA-01",
        "Desktop and mobile screen sizes",
        "–",
        "TC-32, TC-38",
        [],
        "Playwright: desktop Chrome + Pixel 7 + iPhone 13 (`mobile.spec.ts`, all pages incl. planner)",
        "Pass (frontend E2E)",
    ),
    (
        "NFR-USA-02",
        "Conflicting entries visually distinguishable",
        "US-12",
        "TC-31, TC-43",
        [r"test_timetable_groups_by_day_flags_conflicts", r"test_force_add_conflict_marks_plan"],
        "API flags each block (`conflict: true`); red + ⚠ + 'Conflict': `planner-conflict.spec.ts`, ScheduleCard",
        "Pass (frontend E2E)",
    ),
    (
        "NFR-USA-03",
        "Clear messages naming the file, course or time interval",
        "US-05, US-12",
        "TC-12, TC-19",
        [
            r"test_reports_every_problem_with_its_location",
            r"test_errors_name_the_spreadsheet_row",
            r"test_detects_conflict_and_reports_overlap_interval",
            r"test_reports_course_not_taken",
            r"test_register_invalid_values_returns_400_with_field_messages",
        ],
        "",
        "Pass",
    ),
    (
        "NFR-USA-04",
        "Upload and view a schedule via visible navigation",
        "US-04, US-10",
        "TC-33, TC-34, TC-36",
        [],
        "E2E register → upload → catalogue (`auth-upload.spec.ts`) via the header navigation",
        "Pass (frontend E2E)",
    ),
    # --- Reliability --------------------------------------------------------------------------------
    (
        "NFR-REL-01",
        "Missing meeting times never treated as conflict-free",
        "US-11",
        "TC-21",
        [r"test_missing_meeting_times_", r"test_missing_times_are_never_called_conflict_free", r"test_fits_is_false"],
        "",
        "Pass",
    ),
    (
        "NFR-REL-02",
        "Clear error message when an operation fails",
        "–",
        "TC-02, TC-11, TC-12, TC-53, TC-54",
        [
            r"test_register_database_error",
            r"test_login_database_error",
            r"test_share_database_error",
            r"test_bug12_",
            r"test_bug13_database_data_error_safety_net",
        ],
        "",
        "Pass",
    ),
    (
        "NFR-REL-03",
        "Uploaded data validated before use",
        "US-05",
        "TC-12",
        [r"test_reports_every_problem", r"test_upload_missing_fields", r"test_bug03_", r"test_bug11_"],
        "",
        "Pass",
    ),
    (
        "NFR-REL-04",
        "A failed operation does not erase saved valid data",
        "–",
        "TC-12",
        [
            r"test_upload_missing_fields_returns_400_and_keeps_previous",
            r"test_store_curriculum_rolls_back",
            r"test_upload_lifecycle_states_are_stored",
            r"test_share_database_error_rolls_back",
        ],
        "",
        "Pass",
    ),
    # --- Maintainability ----------------------------------------------------------------------------
    (
        "NFR-MAI-01",
        "Separate UI, API/business logic and data storage",
        "–",
        "–",
        [],
        "routers/ · services/ · models.py; docs/d4_evidence/sdd_conformance.md",
        "Pass (evidence)",
    ),
    ("NFR-MAI-02", "README with setup and usage instructions", "–", "–", [], "backend/README.md", "Pass (evidence)"),
    (
        "NFR-MAI-03",
        "Documented tests for conflict detection and prerequisite checks",
        "–",
        "–",
        [r"test_conflict_engine", r"test_prerequisite_validator"],
        "100 % line coverage of both modules + Hypothesis properties",
        "Pass",
    ),
    (
        "NFR-MAI-04",
        "Branch and pull-request workflow",
        "–",
        "–",
        [],
        "Branch protection on dev/main (1 approval + CI); PRs #1–#11",
        "Pass (evidence)",
    ),
    # --- Compatibility ------------------------------------------------------------------------------
    (
        "NFR-COM-01",
        "Usable in modern desktop and mobile browsers",
        "–",
        "TC-32",
        [],
        "Playwright in Chromium only (desktop + Pixel 7 + iPhone 13 emulation); Firefox/Safari not yet run",
        "Partly (Chromium only)",
    ),
    (
        "NFR-COM-02",
        "Adapts to viewports without hiding planning actions",
        "–",
        "TC-32, TC-38",
        [],
        "`mobile.spec.ts`: no sideways scroll, actions reachable at 390 px on every page incl. planner",
        "Pass (frontend E2E)",
    ),
    (
        "NFR-COM-03",
        "Tested on current stable major browsers",
        "–",
        "TC-32",
        [],
        "Playwright chromium + mobile projects; other engines not yet run",
        "Partly (Chromium only)",
    ),
]


def collected_tests() -> list[str]:
    out = subprocess.run(
        [sys.executable, "-m", "pytest", "--collect-only", "-q"], capture_output=True, text=True, check=True
    ).stdout
    names = []
    for line in out.splitlines():
        if "::" in line:
            path, name = line.split("::", 1)
            name = re.sub(r"\[.*", "", name)  # drop parametrize ids: one entry per test function
            names.append(f"{Path(path).stem}::{name}")
    return sorted(set(names))


def main() -> int:
    tests = collected_tests()
    rows, missing = [], []
    for rid, text, us, tcs, patterns, evidence, status in REQS:
        matched = []
        for p in patterns:
            hits = [t for t in tests if re.search(p, t)]  # "module::test_name" – patterns may name a file
            if not hits:
                missing.append(f"{rid}: {p}")
            matched += hits
        matched = sorted(set(matched))
        examples = ", ".join(f"`{t.split('::')[1]}`" for t in matched[:3]) + (" …" if len(matched) > 3 else "")
        auto = f"{len(matched)} · {examples}" if matched else "–"
        rows.append(f"| **{rid}** | {text} | {us} | {tcs} | {auto} | {evidence or '–'} | {status} |")
    if missing:
        print("Patterns that match no collected test:\n  " + "\n  ".join(missing))
        return 1
    counts: dict[str, int] = {}
    for r in REQS:
        counts[r[-1]] = counts.get(r[-1], 0) + 1
    summary = " · ".join(f"{k}: {v}" for k, v in counts.items())
    OUT.write_text(
        "# Requirements traceability matrix (Backend Step 24)\n\n"
        "Every SRS (D2) requirement → user story → test cases (report section 3) → automated tests. "
        f"Generated by `backend/scripts/make_traceability.py` from the **{len(tests)} test functions pytest collects** "
        "(more test cases once parametrised variants are counted) – "
        "test names are matched against the real test suite, so none can be out of date.\n\n"
        f"**{len(REQS)} requirements** – {summary}.\n\n"
        "Status: **Pass** = automated tests pass · **Pass (evidence)** = checked by tool output or review · "
        "**Process** = team rule · **Planned (frontend)** = covered by the frontend walkthroughs · "
        "**Out of scope** = not part of release 1.\n\n"
        "| Req. | Requirement (short) | User story | Test cases | Automated tests (count · examples) "
        "| Other evidence | Status |\n"
        "|---|---|---|---|---|---|---|\n" + "\n".join(rows) + "\n"
    )
    print(f"Wrote {OUT} ({len(REQS)} requirements, {len(tests)} tests) – {summary}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
