"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import * as api from "@/lib/api";
import type { Catalog } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";

const selectClass =
  "border-border bg-card text-ink focus-visible:outline-primary min-h-11 w-full rounded-xl border px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 md:text-sm";

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

interface Choice {
  university: string;
  department: string;
  catalogId: number | null;
}

/**
 * "Choose your department" (beyond the SRS): university → department → term, from GET /catalogs.
 * Selecting copies that curriculum into the student's own (POST /curriculum/select); completed courses stay.
 * Renders nothing when no department curriculum has been shared yet, so the page is then the upload form only.
 */
export default function DepartmentPicker({ onSelected }: { onSelected?: () => void }) {
  const [catalogs, setCatalogs] = useState<Catalog[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [choice, setChoice] = useState<Choice>({ university: "", department: "", catalogId: null });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<Catalog | null>(null);

  useEffect(() => {
    let active = true;
    api
      .listCatalogs()
      .then((list) => {
        if (!active) return;
        setCatalogs(list);
        // One university and department (the usual case for now): preselect them and the newest term.
        if (list.length > 0) {
          const first = list[0];
          setChoice({
            university: first.university,
            department: first.department,
            catalogId: first.id,
          });
        }
      })
      .catch((e) => active && setLoadError(e));
    return () => {
      active = false;
    };
  }, []);

  const universities = useMemo(() => unique((catalogs ?? []).map((c) => c.university)), [catalogs]);
  const departments = useMemo(
    () =>
      unique(
        (catalogs ?? []).filter((c) => c.university === choice.university).map((c) => c.department),
      ),
    [catalogs, choice.university],
  );
  const terms = useMemo(
    () =>
      (catalogs ?? []).filter(
        (c) => c.university === choice.university && c.department === choice.department,
      ),
    [catalogs, choice.university, choice.department],
  );
  const selected = terms.find((c) => c.id === choice.catalogId) ?? null;

  function pickUniversity(university: string) {
    const first = (catalogs ?? []).find((c) => c.university === university);
    setChoice({ university, department: first?.department ?? "", catalogId: first?.id ?? null });
    setDone(null);
  }

  function pickDepartment(department: string) {
    const first = (catalogs ?? []).find(
      (c) => c.university === choice.university && c.department === department,
    );
    setChoice({ ...choice, department, catalogId: first?.id ?? null });
    setDone(null);
  }

  async function use() {
    if (!selected) return;
    setSaving(true);
    setError(null);
    setDone(null);
    try {
      await api.selectCatalog(selected.id);
      setDone(selected);
      onSelected?.();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <Card>
        <ErrorAlert error={loadError} />
      </Card>
    );
  }
  if (catalogs === null) {
    return (
      <Card className="flex justify-center">
        <Spinner />
      </Card>
    );
  }
  if (catalogs.length === 0) return null;

  return (
    <Card>
      <section aria-labelledby="department-heading" className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="bg-primary-soft text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <Building2 aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 id="department-heading" className="text-xl">
              Choose your department
            </h2>
            <p className="text-muted text-sm">
              Use your department’s course list instead of uploading a file. Your completed courses
              are kept.
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label htmlFor="catalog-university" className="mb-1.5 block text-sm">
              University
            </label>
            <select
              id="catalog-university"
              value={choice.university}
              onChange={(e) => pickUniversity(e.target.value)}
              className={selectClass}
            >
              {universities.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="catalog-department" className="mb-1.5 block text-sm">
              Department
            </label>
            <select
              id="catalog-department"
              value={choice.department}
              onChange={(e) => pickDepartment(e.target.value)}
              className={selectClass}
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="catalog-term" className="mb-1.5 block text-sm">
              Term
            </label>
            <select
              id="catalog-term"
              value={choice.catalogId ?? ""}
              onChange={(e) => {
                setChoice({ ...choice, catalogId: Number(e.target.value) });
                setDone(null);
              }}
              className={selectClass}
            >
              {terms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.term}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selected && (
          <div className="bg-page rounded-2xl p-4 text-sm">
            <p className="text-ink font-medium">
              {selected.program ?? selected.department} · {selected.course_count} courses
            </p>
            {selected.source && <p className="text-muted mt-1">{selected.source}</p>}
          </div>
        )}

        {error != null && <ErrorAlert error={error} />}
        {done && (
          <Alert tone="green" title="Department curriculum selected">
            {done.department} ({done.term}) is now your curriculum.{" "}
            <Link href="/planner" className="text-primary inline-flex items-center gap-1 underline">
              Go to the planner <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Alert>
        )}

        <div>
          <Button onClick={use} disabled={!selected || saving}>
            {saving ? "Selecting…" : "Use this curriculum"}
          </Button>
        </div>
      </section>
    </Card>
  );
}
