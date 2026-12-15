"use client";

import type { InputHTMLAttributes } from "react";
import { AlertTriangle } from "lucide-react";
import { useT } from "@/lib/i18n";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  id: string;
  label: string;
  /** Small grey help text under the input. */
  hint?: string;
  /** Error message from the server (or a client check); shown under the input with a ⚠ icon. */
  error?: string;
  /** Marks the label "(optional)". */
  optional?: boolean;
}

/** Label + input + hint + error. Wires aria-describedby / aria-invalid so screen readers read the error. */
export default function TextField({
  id,
  label,
  hint,
  error,
  optional,
  className = "",
  ...props
}: TextFieldProps) {
  const t = useT();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm">
        {label}
        {optional && <span className="text-muted"> {t("(optional)")}</span>}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`bg-card text-ink placeholder:text-muted focus-visible:outline-primary min-h-11 w-full rounded-xl border px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-1 md:text-sm ${
          error ? "border-conflict-border" : "border-border"
        } ${className}`}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-muted mt-1.5 text-xs">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-conflict mt-1.5 flex items-start gap-1.5 text-sm">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
