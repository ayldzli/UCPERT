"use client";

import { useEffect, useId, useState } from "react";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import ErrorAlert from "@/components/ErrorAlert";
import * as api from "@/lib/api";
import { courseCode, dayName, formatMeetings } from "@/lib/format";
import type { Course, Day, GenerateResponse, GeneratedTimetable } from "@/lib/types";

const WEEKDAYS: Day[] = ["MON", "TUE", "WED", "THU", "FRI"];
const START_TIMES = ["08:00", "09:00", "10:00", "11:00", "12:00"];
const END_TIMES = ["14:00", "15:00", "16:00", "17:00", "18:00"];
const MAX_COURSES = 12;

interface TimetableGeneratorProps {
  planId: number;
  /** Course codes already in the plan – the starting list. */
  initialCourses: string[];
  /** Called after a timetable replaced the plan's courses. */
  onApplied: () => void;
}

/** `90` → `"1 h 30 min"`, `45` → `"45 min"`, `0` → `"no"`. */
export function gapLabel(minutes: number): string {
  if (minutes === 0) return "no";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/**
 * "Make me a timetable": pick courses and preferences, see up to five timetables without overlaps,
 * and use one. Preferences only rank the options; an option that breaks one says which.
 */
export default function TimetableGenerator({
  planId,
  initialCourses,
  onApplied,
}: TimetableGeneratorProps) {
  const ids = useId();
  const [catalogue, setCatalogue] = useState<Course[] | null>(null);
  const [courses, setCourses] = useState<string[]>(initialCourses);
  const [pick, setPick] = useState("");
  const [earliest, setEarliest] = useState("");
  const [latest, setLatest] = useState("");
  const [freeDays, setFreeDays] = useState<Day[]>([]);
  const [includeFull, setIncludeFull] = useState(false);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .searchCourses({ limit: 200 })
      .then((list) => !cancelled && setCatalogue(list.items))
      .catch((e) => !cancelled && setError(e));
    return () => {
      cancelled = true;
    };
  }, []);

  const choices = (catalogue ?? []).filter((c) => !courses.includes(c.code));

  function changed() {
    setResult(null); // old results no longer match the inputs
  }

  function addCourse() {
    if (!pick || courses.includes(pick) || courses.length >= MAX_COURSES) return;
    setCourses([...courses, pick]);
    setPick("");
    changed();
  }

  function toggleDay(day: Day) {
    setFreeDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));
    changed();
  }

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setResult(
        await api.generateTimetables(planId, {
          courses,
          earliest_start: earliest || undefined,
          latest_end: latest || undefined,
          free_days: freeDays,
          include_full: includeFull,
        }),
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function apply(option: GeneratedTimetable) {
    setBusy(true);
    setError(null);
    try {
      await api.replaceSections(planId, option.section_ids);
      onApplied();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  const select =
    "border-border bg-card text-ink min-h-11 w-full rounded-xl border px-3 text-sm font-medium";

  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted text-sm">
        Choose your courses and we find section combinations that do not overlap.
      </p>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-ink mb-2 font-medium">Courses</legend>
        {courses.length === 0 ? (
          <p className="text-muted text-sm">No courses yet. Add at least one.</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label="Chosen courses">
            {courses.map((code) => (
              <li
                key={code}
                className="border-border bg-page text-ink flex min-h-11 items-center gap-1 rounded-full border pr-1 pl-3 text-sm"
              >
                <span className="font-medium">{courseCode(code)}</span>
                <button
                  type="button"
                  className="text-muted hover:text-ink flex size-9 items-center justify-center rounded-full"
                  aria-label={`Remove ${courseCode(code)}`}
                  onClick={() => {
                    setCourses(courses.filter((c) => c !== code));
                    changed();
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <label htmlFor={`${ids}-pick`} className="sr-only">
            Add a course
          </label>
          <select
            id={`${ids}-pick`}
            className={select}
            value={pick}
            disabled={catalogue == null || courses.length >= MAX_COURSES}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">{catalogue == null ? "Loading courses…" : "Add a course…"}</option>
            {choices.map((c) => (
              <option key={c.code} value={c.code}>
                {courseCode(c.code)} · {c.title}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            icon={<Plus aria-hidden="true" className="size-4" />}
            disabled={!pick}
            onClick={addCourse}
          >
            Add
          </Button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-ink mb-2 font-medium">Preferences</legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${ids}-start`} className="text-muted text-sm">
              Start no earlier than
            </label>
            <select
              id={`${ids}-start`}
              className={select}
              value={earliest}
              onChange={(e) => {
                setEarliest(e.target.value);
                changed();
              }}
            >
              <option value="">Any time</option>
              {START_TIMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${ids}-end`} className="text-muted text-sm">
              Finish by
            </label>
            <select
              id={`${ids}-end`}
              className={select}
              value={latest}
              onChange={(e) => {
                setLatest(e.target.value);
                changed();
              }}
            >
              <option value="">Any time</option>
              {END_TIMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div role="group" aria-labelledby={`${ids}-free`} className="flex flex-col gap-2">
          <span id={`${ids}-free`} className="text-muted text-sm">
            Days I want free
          </span>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const on = freeDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  title={dayName(day)}
                  onClick={() => toggleDay(day)}
                  className={`min-h-11 min-w-12 rounded-xl border px-3 text-sm font-medium ${
                    on
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border bg-card text-ink"
                  }`}
                >
                  {dayName(day).slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
        <label className="text-ink flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={includeFull}
            onChange={(e) => {
              setIncludeFull(e.target.checked);
              changed();
            }}
          />
          Include full sections
        </label>
      </fieldset>

      <Button
        icon={
          busy && !result ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Sparkles aria-hidden="true" className="size-4" />
          )
        }
        disabled={busy || courses.length === 0}
        onClick={() => void generate()}
      >
        Find timetables
      </Button>

      {error != null && <ErrorAlert error={error} />}

      {result && (
        <section aria-labelledby={`${ids}-results`} className="flex flex-col gap-3">
          <h3 id={`${ids}-results`} className="text-ink font-medium" aria-live="polite">
            {result.results.length === 0
              ? "No timetable found"
              : `${result.results.length} timetable${result.results.length === 1 ? "" : "s"} found`}
          </h3>
          {result.problems.length > 0 && (
            <Alert tone="amber" title="Why nothing fits">
              <ul className="list-disc pl-5">
                {result.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Alert>
          )}
          {result.truncated && (
            <p className="text-muted text-sm">
              Many combinations – these are the best found so far. Fewer courses give a full search.
            </p>
          )}
          {result.results.length > 0 && (
            <p className="text-muted text-sm">
              Using a timetable replaces the courses in this plan.
            </p>
          )}
          <ol className="flex flex-col gap-3">
            {result.results.map((option, i) => (
              <li key={option.section_ids.join("-")}>
                <article
                  aria-labelledby={`${ids}-opt-${i}`}
                  className="border-border flex flex-col gap-3 rounded-2xl border p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 id={`${ids}-opt-${i}`} className="text-ink font-medium">
                      Option {i + 1}
                    </h4>
                    <p className="text-muted text-sm">
                      {option.days_on_campus} day{option.days_on_campus === 1 ? "" : "s"} on campus
                      · {gapLabel(option.gap_minutes)} gaps
                    </p>
                  </div>
                  <ul className="flex flex-col gap-2 text-sm">
                    {option.sections.map((s) => (
                      <li key={s.section_id} className="flex flex-col">
                        <span className="text-ink font-medium">
                          {courseCode(s.course)}-{s.section}
                          <span className="text-muted font-normal"> · {s.title}</span>
                        </span>
                        <span className="text-muted">
                          {s.meetings.length > 0
                            ? formatMeetings(s.meetings)
                            : "Time not announced"}
                          {s.seats === 0 && " · Full"}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {option.violations.length === 0 ? (
                    <p className="text-success flex items-center gap-2 text-sm">
                      <Check aria-hidden="true" className="size-4" /> Meets all your preferences
                    </p>
                  ) : (
                    <div className="border-warning-border bg-warning-bg text-warning rounded-xl border p-3 text-sm">
                      <p className="font-medium">Does not meet</p>
                      <ul className="mt-1 list-disc pl-5">
                        {option.violations.map((v) => (
                          <li key={v}>{v}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <Button
                    variant={i === 0 ? "primary" : "secondary"}
                    disabled={busy}
                    onClick={() => void apply(option)}
                  >
                    Use option {i + 1}
                  </Button>
                </article>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
