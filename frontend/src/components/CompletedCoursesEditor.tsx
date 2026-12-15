"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { GraduationCap, Plus, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import type { CompletedCourse, LetterGrade } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";

const GRADES: LetterGrade[] = ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"];
/** Same rule as the server: 2–5 letters, 3–4 digits, optional letter (CS101, BLM1011). */
const CODE_RE = /^[A-Z]{2,5}\d{3,4}[A-Z]?$/;

const selectClass =
  "border-border bg-card text-ink focus-visible:outline-primary min-h-11 rounded-xl border px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 md:text-sm";

export function normaliseCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

interface Loaded {
  key: number;
  rows?: CompletedCourse[];
  error?: unknown;
}

/**
 * "Completed courses" (beyond the SRS): the courses the student has passed, with letter grades, used by the
 * prerequisite checks. Rows are edited locally and saved together (PUT /curriculum/completed replaces the list).
 * `refreshKey` reloads it, e.g. after choosing a department (course titles come from the active curriculum).
 */
export default function CompletedCoursesEditor({ refreshKey = 0 }: { refreshKey?: number }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [rows, setRows] = useState<CompletedCourse[]>([]);
  const [dirty, setDirty] = useState(false);
  const [code, setCode] = useState("");
  const [grade, setGrade] = useState<LetterGrade | "">("");
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getCompletedCourses()
      .then((data) => {
        if (!active) return;
        setLoaded({ key: refreshKey, rows: data.items });
        setRows(data.items);
        setDirty(false);
      })
      .catch((error) => active && setLoaded({ key: refreshKey, error }));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  function change(next: CompletedCourse[]) {
    setRows(next);
    setDirty(true);
    setSaved(false);
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const clean = normaliseCode(code);
    if (!CODE_RE.test(clean)) {
      setAddError("Use a course code like CS101 or BLM1011.");
      return;
    }
    if (!grade) {
      setAddError("Choose a grade.");
      return;
    }
    setAddError(null);
    const existing = rows.find((r) => r.code === clean);
    if (existing) {
      change(rows.map((r) => (r.code === clean ? { ...r, grade } : r)));
    } else {
      change(
        [...rows, { code: clean, grade, title: null }].sort((a, b) => a.code.localeCompare(b.code)),
      );
    }
    setCode("");
    setGrade("");
  }

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      const result = await api.saveCompletedCourses(
        rows.map(({ code, grade }) => ({ code, grade })),
      );
      setRows(result.items);
      setDirty(false);
      setSaved(true);
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  }

  const loading = loaded?.key !== refreshKey;

  return (
    <Card>
      <section aria-labelledby="completed-heading" className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="bg-primary-soft text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <GraduationCap aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 id="completed-heading" className="text-xl">
              Completed courses
            </h2>
            <p className="text-muted text-sm">
              Courses you have passed, with your letter grade. The planner uses them to check
              prerequisites.
            </p>
          </div>
        </div>

        {loading && <Spinner />}
        {!loading && loaded?.error != null && <ErrorAlert error={loaded.error} />}

        {!loading && loaded?.rows && (
          <>
            {rows.length === 0 ? (
              <p className="text-muted text-sm">No completed courses yet.</p>
            ) : (
              <ul className="divide-border border-border divide-y rounded-2xl border">
                {rows.map((row) => (
                  <li key={row.code} className="flex items-center gap-3 px-4 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{row.code}</p>
                      {row.title && <p className="text-muted truncate text-sm">{row.title}</p>}
                    </div>
                    <label className="sr-only" htmlFor={`grade-${row.code}`}>
                      Grade for {row.code}
                    </label>
                    <select
                      id={`grade-${row.code}`}
                      value={row.grade}
                      onChange={(e) =>
                        change(
                          rows.map((r) =>
                            r.code === row.code
                              ? { ...r, grade: e.target.value as LetterGrade }
                              : r,
                          ),
                        )
                      }
                      className={selectClass}
                    >
                      {GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Remove ${row.code}`}
                      onClick={() => change(rows.filter((r) => r.code !== row.code))}
                      className="text-muted hover:bg-page hover:text-conflict flex size-11 shrink-0 items-center justify-center rounded-xl"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={add} noValidate className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1 basis-40">
                  <label htmlFor="completed-code" className="mb-1.5 block text-sm">
                    Course code
                  </label>
                  <input
                    id="completed-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. BLM1011"
                    autoCapitalize="characters"
                    aria-invalid={addError ? true : undefined}
                    aria-describedby={addError ? "completed-add-error" : undefined}
                    className={`${selectClass} w-full ${addError ? "border-conflict-border" : ""}`}
                  />
                </div>
                <div>
                  <label htmlFor="completed-grade" className="mb-1.5 block text-sm">
                    Grade
                  </label>
                  <select
                    id="completed-grade"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value as LetterGrade)}
                    className={selectClass}
                  >
                    <option value="">Choose</option>
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  type="submit"
                  variant="secondary"
                  icon={<Plus aria-hidden="true" className="size-4" />}
                >
                  Add
                </Button>
              </div>
              {addError && (
                <p id="completed-add-error" className="text-conflict text-sm">
                  {addError}
                </p>
              )}
            </form>

            {saveError != null && <ErrorAlert error={saveError} />}
            {saved && !dirty && <Alert tone="green" title="Completed courses saved" />}

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} disabled={!dirty || saving}>
                {saving ? "Saving…" : "Save completed courses"}
              </Button>
              {dirty && <p className="text-muted text-sm">You have unsaved changes.</p>}
            </div>
          </>
        )}
      </section>
    </Card>
  );
}
