/** Types mirroring docs/walkthroughs/API_CONTRACT.md field-for-field. */

export type Day = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
export type Role = "student" | "advisor" | "admin";
export type PlanStatus = "empty" | "valid_draft" | "has_conflicts" | "shared" | "reviewed";

// ---- errors -------------------------------------------------------------------------------

export interface FieldError {
  field: string;
  message: string;
}

export interface OverlapDetails {
  conflicts: ConflictPair[];
  alternatives: Alternative[];
}

export interface ApiErrorBody {
  error: string;
  /** A field list for 400/403; an object only for the 409 "section overlaps" error. */
  details?: FieldError[] | OverlapDetails;
  /** Present on unexpected 500 errors. */
  request_id?: string;
}

// ---- auth ---------------------------------------------------------------------------------

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  student_number: string | null;
  department: string | null;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
  role?: "student" | "advisor";
  student_number?: string;
  department?: string;
  /** Required when role is "advisor". */
  advisor_code?: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
}

// ---- curriculum ---------------------------------------------------------------------------

/** "CATALOG" = a department curriculum the student selected (beyond the SRS). */
export type CurriculumFormat = "JSON" | "PDF" | "XLSX" | "CATALOG";

export interface UploadResult {
  upload_id: number;
  status: string;
  format: CurriculumFormat;
  program: string;
  course_count: number;
  completed_course_count: number;
  message: string;
}

export interface ActiveCurriculum {
  upload_id: number;
  filename: string;
  format: CurriculumFormat;
  program: string;
  status: string;
  course_count: number;
  /** null for an uploaded file; otherwise the department curriculum it was copied from. */
  catalog: CatalogLink | null;
}

// ---- department curricula (beyond the SRS) ----------------------------------------------

/** GET /catalogs item: a department curriculum an admin has shared. */
export interface Catalog {
  id: number;
  university: string;
  department: string;
  term: string;
  program: string | null;
  course_count: number;
  source: string | null;
  updated_at: string;
}

/** Where the active curriculum came from. A deleted department curriculum has id null and removed true. */
export type CatalogLink =
  | (Catalog & { removed: false; update_available: boolean })
  | { id: null; removed: true; update_available: false };

/** POST /curriculum/select */
export interface SelectResult extends UploadResult {
  catalog: CatalogLink;
}

/** GET /admin/catalogs item */
export interface AdminCatalog extends Catalog {
  students: number;
}

/** POST/PUT /admin/catalogs: what was dropped from the uploaded file. */
export interface AdminCatalogResult extends Catalog {
  removed: { instructors: number; completed_courses: number };
}

// ---- completed courses (beyond the SRS) ---------------------------------------------------

export type LetterGrade = "AA" | "BA" | "BB" | "CB" | "CC" | "DC" | "DD" | "FD" | "FF";

export interface CompletedCourse {
  code: string;
  grade: LetterGrade;
  /** From the active curriculum; null when the course is not in it. */
  title: string | null;
}

/** GET/PUT /curriculum/completed */
export interface CompletedCourses {
  items: CompletedCourse[];
  grades: LetterGrade[];
}

// ---- courses ------------------------------------------------------------------------------

export interface Meeting {
  day: Day;
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  location: string | null;
}

export interface Section {
  id: number;
  section: string;
  instructor: string | null;
  available_seats: number | null;
  meetings: Meeting[];
  time_unavailable: boolean;
}

export interface Prerequisite {
  code: string;
  min_grade: string;
}

export interface Course {
  id: number;
  code: string;
  title: string;
  credits: number | null;
  is_elective: boolean;
  category: string | null;
  prerequisites: Prerequisite[];
  sections: Section[];
}

export interface CourseList {
  total: number;
  items: Course[];
  /** Only when total is 0, e.g. "No courses match 'astrophysics'." */
  message?: string;
}

export interface SearchCoursesParams {
  q?: string;
  electivesOnly?: boolean;
  limit?: number;
  offset?: number;
}

// ---- plans --------------------------------------------------------------------------------

export interface PlanSummary {
  id: number;
  semester: string;
  status: PlanStatus;
  course_count: number;
  advisor_comment: string | null;
  outdated: boolean;
}

/** Response of POST /plans. */
export interface Plan {
  id: number;
  semester: string;
  status: PlanStatus;
}

export interface TimetableBlock {
  section_id: number;
  course: string;
  title: string;
  section: string;
  start: string;
  end: string;
  location: string | null;
  conflict: boolean;
  outdated?: boolean;
}

export interface Timetable {
  plan_id: number;
  semester: string;
  status: PlanStatus;
  total_credits: number;
  course_count: number;
  /** MON–FRI always present; SAT/SUN only when a class meets then. */
  days: Partial<Record<Day, TimetableBlock[]>>;
  /** Section labels without meeting times, e.g. "HIST120-01". */
  time_unavailable: string[];
  advisor_comment: string | null;
  outdated_section_ids: number[];
  /** Present when outdated_section_ids is not empty. */
  message?: string;
}

export interface SectionRef {
  id: number;
  course: string;
  section: string;
}

export interface ConflictPair {
  section_a: SectionRef;
  section_b: SectionRef;
  day: Day;
  overlap_start: string;
  overlap_end: string;
  message: string;
}

export interface TimeUnavailableItem {
  section_id: number;
  course: string;
  section: string;
  message: string;
}

export interface ConflictReport {
  plan_id: number;
  conflict_free: boolean;
  conflicts: ConflictPair[];
  time_unavailable: TimeUnavailableItem[];
}

export interface AlternativeMeeting {
  day: Day;
  start: string;
  end: string;
}

export interface Alternative {
  section_id: number;
  course: string;
  section: string;
  available_seats: number | null;
  meetings: AlternativeMeeting[];
}

export interface AlternativesResponse {
  section_id: number;
  alternatives: Alternative[];
  /** E.g. "No other section of CS201 fits your current plan." */
  message?: string;
}

export interface AddSectionResponse {
  plan: Timetable;
  conflicts: ConflictPair[];
}

export interface PrerequisiteWarning {
  course: string;
  requires: string;
  min_grade: string;
  reason: "not_taken" | "grade_too_low";
  actual_grade: string | null;
  message: string;
}

export interface PrerequisiteReport {
  plan_id: number;
  all_met: boolean;
  warnings: PrerequisiteWarning[];
}

// ---- recommendations ----------------------------------------------------------------------

export interface ElectiveSuggestion {
  code: string;
  title: string;
  category: string;
  credits: number | null;
  score: number;
  reasons: string[];
  /** Section codes, for display. */
  fitting_sections: string[];
  /** Matching section ids in the same order – POST one to add the elective. */
  fitting_section_ids: number[];
}

export interface ElectiveResponse {
  available: boolean;
  suggestions: ElectiveSuggestion[];
  message?: string;
}

export interface ElectivesParams {
  planId?: number;
  interests?: string[];
  limit?: number;
}

// ---- sharing ------------------------------------------------------------------------------

export interface ShareResult {
  share_token: string;
  advisor: string;
  status: PlanStatus;
}

/** GET /plans/{id}/shares – active links only. */
export interface ShareLink {
  share_token: string;
  advisor: string;
  advisor_name: string;
  shared_at: string;
}

export interface StudentRef {
  name: string;
  student_number: string | null;
}

/** GET /shared – the advisor's inbox. */
export interface SharedInboxItem {
  share_token: string;
  plan_id: number;
  semester: string;
  status: PlanStatus;
  student: StudentRef;
  shared_at: string;
}

export interface SharedPlan {
  student: StudentRef;
  timetable: Timetable;
  conflicts: ConflictReport;
  prerequisite_warnings: PrerequisiteWarning[];
}

export interface ReviewResult {
  plan_id: number;
  status: PlanStatus;
}
