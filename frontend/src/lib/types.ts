
// ================================
// Common
// ================================

export type UserRole = "student" | "advisor";

export type Day =
  | "MON"
  | "TUE"
  | "WED"
  | "THU"
  | "FRI"
  | "SAT"
  | "SUN";

export type PlanStatus =
  | "empty"
  | "valid_draft"
  | "has_conflicts"
  | "shared"
  | "reviewed";

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiError {
  error: string;
  details?:
    | ApiErrorDetail[]
    | {
        conflicts: SectionConflict[];
        alternatives: SectionAlternative[];
      };
}

// ================================
// Authentication
// ================================

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
  role?: UserRole;
  student_number?: string;
  department?: string;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  student_number?: string | null;
  department?: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
}

// ================================
// Curriculum
// ================================

export interface CurriculumUploadResponse {
  upload_id: number;
  status: string;
  format: string;
  program: string;
  course_count: number;
  completed_course_count: number;
  message: string;
}

export interface ActiveCurriculum {
  upload_id: number;
  filename: string;
  format: string;
  program: string;
  status: string;
  course_count: number;
}

// ================================
// Courses
// ================================

export interface Prerequisite {
  code: string;
  min_grade: string;
}

export interface Meeting {
  day: Day;
  start: string;
  end: string;
  location: string | null;
}

export interface CourseSection {
  id: number;
  section: string;
  instructor: string | null;
  available_seats: number | null;
  meetings: Meeting[];
  time_unavailable: boolean;
}

export interface Course {
  id: number;
  code: string;
  title: string;
  credits: number;
  is_elective: boolean;
  category: string | null;
  prerequisites: Prerequisite[];
  sections: CourseSection[];
}

export interface CoursesResponse {
  total: number;
  items: Course[];
  message?: string;
}

// ================================
// Plans
// ================================

export interface PlanSummary {
  id: number;
  semester: string;
  status: PlanStatus;
  course_count: number;
}

export interface CreatePlanRequest {
  semester: string;
}

export interface CreatePlanResponse {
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
}

export interface PlanTimetable {
  plan_id: number;
  semester: string;
  status: PlanStatus;
  total_credits: number;
  course_count: number;
  days: Partial<Record<Day, TimetableBlock[]>>;
  time_unavailable: string[];
}

export interface AddSectionRequest {
  section_id: number;
  force: boolean;
}

export interface AddSectionResponse {
  plan: PlanTimetable;
  conflicts: SectionConflict[];
}

// ================================
// Conflicts and Alternatives
// ================================

export interface ConflictSection {
  id: number;
  course: string;
  section: string;
}

export interface SectionConflict {
  section_a: ConflictSection;
  section_b: ConflictSection;
  day: Day;
  overlap_start: string;
  overlap_end: string;
  message: string;
}

export interface SectionAlternative {
  section_id: number;
  course: string;
  section: string;
  available_seats: number | null;
  meetings: Omit<Meeting, "location">[];
}

export interface PlanConflictsResponse {
  plan_id: number;
  conflict_free: boolean;
  conflicts: SectionConflict[];
  time_unavailable: {
    section_id: number;
    course: string;
    section: string;
    message: string;
  }[];
}

export interface SectionAlternativesResponse {
  section_id: number;
  alternatives: SectionAlternative[];
  message?: string;
}

// ================================
// Prerequisites
// ================================

export interface PrerequisiteWarning {
  course: string;
  requires: string;
  min_grade: string;
  reason: "not_taken" | "grade_too_low";
  actual_grade: string | null;
  message: string;
}

export interface PlanPrerequisitesResponse {
  plan_id: number;
  all_met: boolean;
  warnings: PrerequisiteWarning[];
}

// ================================
// Recommendations
// ================================

export interface ElectiveSuggestion {
  code: string;
  title: string;
  category: string;
  credits: number;
  score: number;
  reasons: string[];
  fitting_sections: string[];
  fitting_section_ids: number[];
}

export interface ElectiveRecommendationsResponse {
  available: boolean;
  suggestions: ElectiveSuggestion[];
  message?: string;
}

// ================================
// Advisor Sharing
// ================================

export interface SharePlanRequest {
  advisor_email: string;
}

export interface SharePlanResponse {
  share_token: string;
  advisor: string;
  status: string;
}

export interface SharedPlanResponse {
  student: {
    name: string;
    student_number: string;
  };
  timetable: PlanTimetable;
  conflicts: PlanConflictsResponse;
  prerequisite_warnings: PrerequisiteWarning[];
}

export interface ReviewPlanRequest {
  comment: string;
}

export interface ReviewPlanResponse {
  plan_id: number;
  status: PlanStatus;
}
