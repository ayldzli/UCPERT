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
  /** Beyond the SRS: false until the link in the registration email is used. */
  email_verified?: boolean;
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

export interface UploadResult {
  upload_id: number;
  status: string;
  format: "JSON" | "PDF" | "XLSX";
  program: string;
  course_count: number;
  completed_course_count: number;
  message: string;
}

export interface ActiveCurriculum {
  upload_id: number;
  filename: string;
  format: "JSON" | "PDF" | "XLSX";
  program: string;
  status: string;
  course_count: number;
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
  /** The elective categories in this curriculum – the planner's interest filters. */
  categories?: string[];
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
  /** true: the plan was already shared with this advisor – the same link is returned (no second inbox entry). */
  already_shared?: boolean;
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

// ---- account and admin (beyond the SRS) ----------------------------------------------------

/** POST /auth/password */
export interface PasswordChanged {
  message: string;
  other_sessions_ended: number;
}

/** PATCH /plans/{id} */
export interface PlanRenamed {
  id: number;
  semester: string;
  status: PlanStatus;
}

/** GET /admin/stats */
export interface AdminStats {
  /** Roles with no accounts are missing. */
  users: { total: number; student?: number; advisor?: number; admin?: number };
  curriculum_uploads: Record<string, number>;
  plans: Record<string, number>;
  active_share_links: number;
}

export interface AdminUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  student_number: string | null;
  department: string | null;
  created_at: string;
  plan_count: number;
  upload_count: number;
}

export interface AdminUserList {
  total: number;
  items: AdminUser[];
}

export interface AdminAuditItem {
  id: number;
  admin: string;
  action: string;
  target: string | null;
  details: string | null;
  at: string;
}

export interface AdminAuditList {
  total: number;
  items: AdminAuditItem[];
}
