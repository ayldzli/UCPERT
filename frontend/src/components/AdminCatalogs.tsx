"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { FileUp, Trash2, Upload } from "lucide-react";
import * as api from "@/lib/api";
import { fieldErrors } from "@/lib/api";
import type { AdminCatalog, AdminCatalogResult } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import TextField from "@/components/TextField";

function removedNote(result: AdminCatalogResult): string {
  const { instructors, completed_courses } = result.removed;
  const parts = [];
  if (instructors) parts.push(`${instructors} instructor name${instructors === 1 ? "" : "s"}`);
  if (completed_courses)
    parts.push(`${completed_courses} completed course${completed_courses === 1 ? "" : "s"}`);
  return parts.length ? ` Not stored (personal data): ${parts.join(" and ")}.` : "";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** One shared department curriculum: details, Replace file, Delete (with an inline confirmation). */
function CatalogItem({
  catalog,
  onChanged,
}: {
  catalog: AdminCatalog;
  onChanged: (message: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const name = `${catalog.university} – ${catalog.department} (${catalog.term})`;

  async function replace(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.adminReplaceCatalog(catalog.id, file);
      onChanged(`Replaced ${name}: ${result.course_count} courses.${removedNote(result)}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.adminDeleteCatalog(catalog.id);
      onChanged(`Deleted ${name}. Students who chose it keep their copy.`);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <li className="border-border flex flex-col gap-3 rounded-2xl border p-4">
      <div>
        <h2 className="text-ink text-base font-medium">
          {catalog.university} – {catalog.department}
        </h2>
        <p className="text-muted text-sm">
          {catalog.term} · {catalog.course_count} courses · used by {catalog.students}{" "}
          {catalog.students === 1 ? "student" : "students"} · updated{" "}
          {formatDate(catalog.updated_at)}
        </p>
        {catalog.source && <p className="text-muted mt-1 text-sm break-words">{catalog.source}</p>}
      </div>
      {error != null && <ErrorAlert error={error} />}
      {confirming ? (
        <div className="bg-conflict-bg flex flex-wrap items-center gap-3 rounded-xl p-3 text-sm">
          <p className="text-ink flex-1 basis-48">
            Delete {catalog.department} ({catalog.term})? Students who chose it keep their copy.
          </p>
          <Button variant="danger" disabled={busy} onClick={remove}>
            Delete
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <input
            ref={fileRef}
            id={`replace-${catalog.id}`}
            type="file"
            accept=".json,.pdf,.xlsx"
            className="sr-only"
            onChange={(e) => replace(e.target.files?.[0])}
          />
          <label
            htmlFor={`replace-${catalog.id}`}
            className={`border-border bg-card text-ink hover:bg-page inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-medium ${
              busy ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <FileUp aria-hidden="true" className="size-4" />
            {busy ? "Working…" : "Replace file"}
            <span className="sr-only"> for {name}</span>
          </label>
          <Button
            variant="secondary"
            disabled={busy}
            icon={<Trash2 aria-hidden="true" className="size-4" />}
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${name}`}
          >
            Delete
          </Button>
        </div>
      )}
    </li>
  );
}

const EMPTY_FORM = { university: "", department: "", term: "", source: "" };

/**
 * Admin page (beyond the SRS): share department curricula with every student. Uses the same file formats and
 * checks as a student upload; instructor names and completed courses in the file are never stored.
 */
export default function AdminCatalogs() {
  const [catalogs, setCatalogs] = useState<AdminCatalog[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setCatalogs(await api.adminListCatalogs());
      setLoadError(null);
    } catch (e) {
      setLoadError(e);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .adminListCatalogs()
      .then((list) => active && setCatalogs(list))
      .catch((e) => active && setLoadError(e));
    return () => {
      active = false;
    };
  }, []);

  function changed(text: string) {
    setMessage(text);
    void load();
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError(
        new api.ApiError(400, {
          error: "Choose a curriculum file.",
          details: [{ field: "file", message: "A JSON, PDF or Excel (.xlsx) file is required." }],
        }),
      );
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.adminCreateCatalog({ ...form, file });
      setForm(EMPTY_FORM);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      changed(
        `Added ${result.university} – ${result.department} (${result.term}): ${result.course_count} courses.${removedNote(result)}`,
      );
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  const errors = fieldErrors(error);
  const field = (name: keyof typeof EMPTY_FORM) => ({
    id: `catalog-${name}`,
    value: form[name],
    error: errors[name],
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: ev.target.value }),
  });

  return (
    <>
      <Card>
        <h1 className="text-3xl">Department curricula</h1>
        <p className="text-muted mt-1">
          Share a department’s course list once; students choose it on their Curriculum page instead
          of uploading a file. Instructor names and grades in the file are not stored.
        </p>
        {message && (
          <Alert tone="green" className="mt-4">
            {message}
          </Alert>
        )}
        <div className="mt-4">
          {loadError != null && <ErrorAlert error={loadError} />}
          {catalogs === null && loadError == null && <Spinner />}
          {catalogs?.length === 0 && (
            <p className="text-muted text-sm">
              No department curricula yet. Add the first one below.
            </p>
          )}
          {catalogs && catalogs.length > 0 && (
            <ul className="flex flex-col gap-3">
              {catalogs.map((c) => (
                <CatalogItem key={`${c.id}-${c.updated_at}`} catalog={c} onChanged={changed} />
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card>
        <form onSubmit={add} noValidate className="flex flex-col gap-4">
          <h2 className="text-xl">Add a department curriculum</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="University"
              placeholder="Yıldız Teknik Üniversitesi"
              {...field("university")}
            />
            <TextField
              label="Department"
              placeholder="Bilgisayar Mühendisliği"
              {...field("department")}
            />
            <TextField
              label="Term"
              placeholder="2026-2027 Bahar"
              hint="Students see the newest term first."
              {...field("term")}
            />
            <TextField
              label="Source"
              optional
              placeholder="Where the course facts come from, and when"
              {...field("source")}
            />
          </div>
          <div>
            <label htmlFor="catalog-file" className="mb-1.5 block text-sm">
              Curriculum file (JSON, PDF or Excel)
            </label>
            <input
              ref={fileRef}
              id="catalog-file"
              type="file"
              accept=".json,.pdf,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              aria-invalid={errors.file ? true : undefined}
              className="text-ink file:border-border file:bg-card file:text-ink block w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border file:px-4 file:text-sm file:font-medium"
            />
          </div>
          {error != null && <ErrorAlert error={error} />}
          <div>
            <Button
              type="submit"
              disabled={saving}
              icon={<Upload aria-hidden="true" className="size-4" />}
            >
              {saving ? "Adding…" : "Add department curriculum"}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
