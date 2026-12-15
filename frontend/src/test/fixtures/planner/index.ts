/**
 * Real API responses (saved from the backend with `seed_perf_data.py 3`, student000), typed with the shared types.
 * Plan 1 has six courses and the MATH221 / PSY101 overlap on Tuesday and Thursday.
 */
import type {
  AlternativesResponse,
  ApiErrorBody,
  ConflictReport,
  CourseList,
  ElectiveResponse,
  PlanSummary,
  PrerequisiteReport,
  Timetable,
} from "@/lib/types";
import alternativesJson from "./alternatives.json";
import alternativesNoneJson from "./alternatives_none.json";
import conflictsJson from "./conflicts.json";
import coursesJson from "./courses.json";
import electivesJson from "./electives.json";
import overlapJson from "./overlap_409.json";
import plansJson from "./plans.json";
import prerequisitesJson from "./prerequisites.json";
import timetableCleanJson from "./timetable_clean.json";
import timetableConflictJson from "./timetable_conflict.json";
import timetableTimeUnavailableJson from "./timetable_time_unavailable.json";

export const timetableConflict = timetableConflictJson as Timetable;
export const timetableClean = timetableCleanJson as Timetable;
export const timetableTimeUnavailable = timetableTimeUnavailableJson as Timetable;
export const conflicts = conflictsJson as ConflictReport;
export const alternatives = alternativesJson as AlternativesResponse;
export const alternativesNone = alternativesNoneJson as AlternativesResponse;
export const overlap409 = overlapJson as ApiErrorBody;
export const prerequisites = prerequisitesJson as PrerequisiteReport;
export const electives = electivesJson as ElectiveResponse;
export const courses = coursesJson as CourseList;
export const plans = plansJson as PlanSummary[];

/** A plan with no courses yet. */
export const timetableEmpty: Timetable = {
  ...timetableClean,
  status: "empty",
  course_count: 0,
  total_credits: 0,
  days: {},
  time_unavailable: [],
};

export const noConflicts: ConflictReport = {
  plan_id: 1,
  conflict_free: true,
  conflicts: [],
  time_unavailable: [],
};
