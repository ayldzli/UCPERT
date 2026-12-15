/**
 * Pure schedule logic for the weekly planner (Frontend B Steps 6 and 10) – no React, easy to unit test.
 * Works on the API shapes from `types.ts` (GET /plans/{id}, GET /plans/{id}/conflicts).
 */
import { t } from "./i18n";
import type { ConflictPair, Day, Timetable, TimetableBlock } from "./types";

export const WEEK: Day[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const WORK_WEEK: Day[] = ["MON", "TUE", "WED", "THU", "FRI"];

/** The design's course colours, in assignment order. Red is reserved for conflicts. */
export const COURSE_COLORS = ["blue", "purple", "green", "amber"] as const;
export type CourseColor = (typeof COURSE_COLORS)[number];

/** `"10:30"` → `630` (minutes after midnight). */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Blocks of one day, sorted by start time. */
export function blocksOf(timetable: Timetable, day: Day): TimetableBlock[] {
  return [...(timetable.days[day] ?? [])].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

/** Monday–Friday always; Saturday/Sunday only when they have classes. */
export function visibleDays(timetable: Timetable): Day[] {
  return WEEK.filter((d) => WORK_WEEK.includes(d) || (timetable.days[d]?.length ?? 0) > 0);
}

/** True if any class that day is part of a conflict (makes the whole day card red). */
export function dayHasConflict(blocks: TimetableBlock[]): boolean {
  return blocks.some((b) => b.conflict);
}

/** All course codes in the plan, sorted – the stable basis for colours. */
export function planCourseCodes(timetable: Timetable): string[] {
  const codes = new Set<string>();
  for (const day of WEEK) for (const b of timetable.days[day] ?? []) codes.add(b.course);
  return [...codes].sort();
}

/**
 * Colour for a course: its position among the sorted course codes picks blue, purple, green, amber, then repeats.
 * Sorting keeps a course's colour stable when other courses are added or removed before or after it in time.
 */
export function courseColor(code: string, allCodes: string[]): CourseColor {
  const sorted = [...new Set(allCodes)].sort();
  const index = sorted.indexOf(code);
  return COURSE_COLORS[(index < 0 ? 0 : index) % COURSE_COLORS.length];
}

/** Total class time per week in hours (e.g. 13.5). */
export function weeklyHours(timetable: Timetable): number {
  let minutes = 0;
  for (const day of WEEK) {
    for (const b of timetable.days[day] ?? []) minutes += toMinutes(b.end) - toMinutes(b.start);
  }
  return Math.round((minutes / 60) * 10) / 10;
}

export interface PlanSummaryNumbers {
  courses: number;
  credits: number;
  hours: number;
  /** Distinct pairs of courses that clash ("1 course conflict"). */
  conflictCourses: number;
  /** Overlap entries, one per day ("2 overlapping meetings"). */
  overlappingMeetings: number;
}

export function summary(timetable: Timetable, conflicts: ConflictPair[]): PlanSummaryNumbers {
  const pairs = new Set(
    conflicts.map((c) => [c.section_a.id, c.section_b.id].sort((a, b) => a - b).join("-")),
  );
  return {
    courses: timetable.course_count,
    credits: timetable.total_credits,
    hours: weeklyHours(timetable),
    conflictCourses: pairs.size,
    overlappingMeetings: conflicts.length,
  };
}

/** `1 → "1 course conflict"`, `2 → "2 course conflicts"`. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  // The English text is the translation key, e.g. "{n} course conflicts" (src/locales/tr.ts).
  return t(`{n} ${count === 1 ? singular : pluralForm}`, { n: count });
}

export interface PlannedCourse {
  sectionId: number;
  course: string;
  title: string;
  section: string;
  conflict: boolean;
  outdated: boolean;
  meetings: { day: Day; start: string; end: string; location: string | null }[];
}

/** One entry per planned section with all its meetings, in week order (for the List view and details). */
export function uniqueCourses(timetable: Timetable): PlannedCourse[] {
  const byId = new Map<number, PlannedCourse>();
  for (const day of WEEK) {
    for (const b of blocksOf(timetable, day)) {
      let entry = byId.get(b.section_id);
      if (!entry) {
        entry = {
          sectionId: b.section_id,
          course: b.course,
          title: b.title,
          section: b.section,
          conflict: false,
          outdated: false,
          meetings: [],
        };
        byId.set(b.section_id, entry);
      }
      entry.conflict ||= b.conflict;
      entry.outdated ||= Boolean(b.outdated);
      entry.meetings.push({ day, start: b.start, end: b.end, location: b.location });
    }
  }
  return [...byId.values()].sort((a, b) => a.course.localeCompare(b.course));
}

/**
 * Minutes of overlap and the days, for "These courses overlap for 30 minutes on Tuesday and Thursday."
 * Uses the longest single overlap (the usual case is the same slot on several days).
 */
export function overlapFacts(conflicts: ConflictPair[]): { minutes: number; days: Day[] } {
  const days = WEEK.filter((d) => conflicts.some((c) => c.day === d));
  const minutes = Math.max(
    0,
    ...conflicts.map((c) => toMinutes(c.overlap_end) - toMinutes(c.overlap_start)),
  );
  return { minutes, days };
}

/** The section to offer alternatives for: the conflicting section with the highest id (added last). */
export function sectionToResolve(conflicts: ConflictPair[]): number | null {
  const ids = conflicts.flatMap((c) => [c.section_a.id, c.section_b.id]);
  return ids.length ? Math.max(...ids) : null;
}
