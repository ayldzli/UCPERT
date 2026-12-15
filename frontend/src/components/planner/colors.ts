import type { CourseColor } from "@/lib/timetable";

/** Tailwind classes per course colour (literal strings so Tailwind can see them). Red is only for conflicts. */
export const BLOCK_STYLES: Record<CourseColor | "conflict", string> = {
  blue: "border-course-blue/50 bg-course-blue-bg text-course-blue",
  purple: "border-course-purple/50 bg-course-purple-bg text-course-purple",
  green: "border-course-green/50 bg-course-green-bg text-course-green",
  amber: "border-course-amber/50 bg-course-amber-bg text-course-amber",
  conflict: "border-conflict bg-conflict-bg text-conflict",
};
