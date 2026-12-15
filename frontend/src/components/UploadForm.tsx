"use client";

import { useRef, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import Link from "next/link";
import { FileUp, UploadCloud } from "lucide-react";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import type { UploadResult } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import ErrorAlert from "@/components/ErrorAlert";
import { t as tNow, useT } from "@/lib/i18n";

const ALLOWED_EXTENSIONS = [".json", ".pdf", ".xlsx"];

function hasAllowedExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** The same 415 body the server sends, so a wrong file type reads identically on both sides. */
function unsupportedTypeError(filename: string): ApiError {
  return new ApiError(415, {
    error: tNow("Unsupported file type. Please upload a .json, .pdf or .xlsx curriculum file."),
    details: [
      {
        field: "file",
        message: tNow("'{name}' is not JSON, PDF or Excel (.xlsx).", { name: filename }),
      },
    ],
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UploadForm({
  onUploaded,
}: {
  onUploaded?: (result: UploadResult) => void;
}) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [dragOver, setDragOver] = useState(false);

  function chooseFile(chosen: File | undefined) {
    if (!chosen) return;
    setResult(null);
    if (!hasAllowedExtension(chosen.name)) {
      setFile(null);
      setError(unsupportedTypeError(chosen.name));
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setError(null);
    setFile(chosen);
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    chooseFile(e.dataTransfer.files[0]);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setError(null);
    setResult(null);
    try {
      const uploaded = await api.uploadCurriculum(file);
      setResult(uploaded);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      onUploaded?.(uploaded);
    } catch (err) {
      setError(err); // a failed upload keeps the previous curriculum active (server side)
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label
        htmlFor="curriculum-file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`has-[:focus-visible]:outline-primary flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed p-6 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
          dragOver ? "border-primary bg-primary-soft" : "border-border bg-page"
        }`}
      >
        <UploadCloud aria-hidden="true" className="text-primary size-8" />
        <span className="text-base">{t("Choose a curriculum file or drop it here")}</span>
        <span className="text-muted text-sm">{t("JSON, PDF or Excel (.xlsx) · up to 5 MB")}</span>
        <input
          ref={inputRef}
          id="curriculum-file"
          type="file"
          accept=".json,.pdf,.xlsx"
          className="sr-only"
          onChange={(e) => chooseFile(e.target.files?.[0])}
        />
      </label>

      {file && (
        <p className="flex items-center gap-2 text-sm" data-testid="chosen-file">
          <FileUp aria-hidden="true" className="text-primary size-4 shrink-0" />
          <span className="min-w-0 break-all">
            {file.name} <span className="text-muted">({formatSize(file.size)})</span>
          </span>
        </p>
      )}

      <p className="text-muted text-sm">
        {t("Need a template?")}{" "}
        <a
          href="/templates/curriculum_template.json"
          download
          className="text-primary underline underline-offset-2"
        >
          {t("JSON template")}
        </a>{" "}
        ·{" "}
        <a
          href="/templates/curriculum_template.xlsx"
          download
          className="text-primary underline underline-offset-2"
        >
          {t("Excel template")}
        </a>
      </p>

      <Button type="submit" disabled={!file || uploading} className="w-full md:w-auto">
        {uploading ? t("Uploading…") : t("Upload")}
      </Button>

      {result && (
        <Alert
          tone="green"
          title={t(
            result.course_count === 1
              ? "Curriculum validated – {n} course ({program})"
              : "Curriculum validated – {n} courses ({program})",
            { n: result.course_count, program: result.program ?? "" },
          )}
        >
          <p>
            {t(
              result.completed_course_count === 1
                ? "{n} completed course recorded."
                : "{n} completed courses recorded.",
              { n: result.completed_course_count },
            )}
          </p>
          <Link
            href="/planner"
            className="bg-primary hover:bg-primary-hover mt-3 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-medium text-white"
          >
            {t("Go to planner")}
          </Link>
        </Alert>
      )}
      {error != null && <ErrorAlert error={error} />}

      <p className="text-muted text-xs">
        {t("A failed upload does not replace your current curriculum.")}
      </p>
    </form>
  );
}
