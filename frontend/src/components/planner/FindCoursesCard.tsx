"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import * as api from "@/lib/api";
import type { Course, Section } from "@/lib/types";
import { courseCode, formatDays, formatTimeRange } from "@/lib/format";

const VISIBLE = 3;

interface FindCoursesCardProps {
  /** Section ids already in the plan ("In plan"). */
  plannedIds: Set<number>;
  /** Course codes already in the plan – another section of them cannot be added. */
  plannedCodes: Set<string>;
  missingPrerequisiteCodes?: Set<string>;
  busy: boolean;
  onAdd: (sectionId: number) => void;
}

interface Row {
  course: Course;
  section: Section;
}

function subjectOf(code: string): string {
  return /^[A-Za-z]+/.exec(code)?.[0].toUpperCase() ?? code;
}

/** "Find courses": search, All subjects / Open seats filters, one card per section with "+ Add". */
export default function FindCoursesCard({
  plannedIds,
  plannedCodes,
  missingPrerequisiteCodes = new Set(),
  busy,
  onAdd,
}: FindCoursesCardProps) {
  const [query, setQuery] = useState("");
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [subject, setSubject] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await api.searchCourses({ q: query.trim() || undefined, limit: 100 });
        if (!cancelled) {
          setCourses(result.items);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const subjects = useMemo(
    () => [...new Set((courses ?? []).map((c) => subjectOf(c.code)))].sort(),
    [courses],
  );
  const rows: Row[] = useMemo(
    () =>
      (courses ?? [])
        .filter((c) => !subject || subjectOf(c.code) === subject)
        .flatMap((course) => course.sections.map((section) => ({ course, section })))
        .filter((r) => !openOnly || (r.section.available_seats ?? 0) > 0),
    [courses, subject, openOnly],
  );
  const shown = showAll ? rows : rows.slice(0, VISIBLE);

  return (
    <Card id="find-courses" className="flex scroll-mt-4 flex-col gap-4 print:hidden">
      <h2 className="text-ink text-xl">Find courses</h2>
      <label className="relative block">
        <span className="sr-only">Search courses</span>
        <Search
          aria-hidden="true"
          className="text-muted pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowAll(false);
          }}
          placeholder="Search name or course code"
          className="border-border bg-page min-h-12 w-full rounded-xl border pr-3 pl-10"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="sr-only" htmlFor="subject-filter">
          Subject
        </label>
        <select
          id="subject-filter"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="border-border bg-card text-ink min-h-11 rounded-xl border px-4 text-sm font-medium"
        >
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={openOnly}
          onClick={() => setOpenOnly((v) => !v)}
          className="border-border bg-card text-ink aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary min-h-11 rounded-xl border px-4 text-sm font-medium"
        >
          Open seats
        </button>
      </div>

      <ErrorAlert error={error} />
      {!courses && !error && <Spinner label="Loading courses…" />}
      {courses && (
        <p className="text-muted text-sm" aria-live="polite">
          {rows.length} {rows.length === 1 ? "section" : "sections"} available
        </p>
      )}
      {courses && rows.length === 0 && (
        <p className="text-muted text-sm">No courses match. Try another name or code.</p>
      )}

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1">
        {shown.map(({ course, section }) => {
          const inPlan = plannedIds.has(section.id);
          const otherSection = !inPlan && plannedCodes.has(course.code);
          const full = section.available_seats === 0;
          let state: string | null = null;
          if (inPlan) state = "In plan";
          else if (otherSection) state = "Other section in plan";
          else if (full) state = "Full";
          return (
            <li key={section.id} className="border-border rounded-2xl border p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-ink text-sm font-semibold">{courseCode(course.code)}</p>
                {course.credits != null && (
                  <p className="text-muted text-sm">{course.credits} credits</p>
                )}
              </div>
              <p className="text-ink mt-1 text-lg">{course.title}</p>
              {missingPrerequisiteCodes.has(course.code) && (
                <p className="text-warning mt-1 text-sm font-medium">Prerequisite missing</p>
              )}
              <p className="text-muted mt-1">
                {section.time_unavailable || section.meetings.length === 0
                  ? "Time not published"
                  : `${formatDays(section.meetings)} · ${formatTimeRange(section.meetings[0].start, section.meetings[0].end)}`}
              </p>
              <div className="mt-2 flex items-end justify-between gap-3">
                <p className="text-muted text-sm">
                  Section {section.section}
                  <br />
                  {section.available_seats == null
                    ? "Seats unknown"
                    : `${section.available_seats} seats open`}
                </p>
                {state ? (
                  <span className="text-muted text-sm font-medium">{state}</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAdd(section.id)}
                    aria-label={`Add ${courseCode(course.code)} section ${section.section}`}
                    className="text-ink hover:bg-page inline-flex min-h-11 items-center gap-1 rounded-xl px-3 font-medium disabled:opacity-50"
                  >
                    <Plus aria-hidden="true" className="size-5" />
                    Add
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > VISIBLE && !showAll && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="text-primary inline-flex min-h-11 items-center gap-1 self-start font-medium hover:underline"
        >
          View all {rows.length} sections
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      )}
    </Card>
  );
}
