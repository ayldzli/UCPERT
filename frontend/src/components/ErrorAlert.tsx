"use client";

import { ApiError } from "@/lib/api";
import type { FieldError } from "@/lib/types";
import Alert from "@/components/Alert";
import { useT } from "@/lib/i18n";

/** Shows an ApiError's text, its field list (if any) and, small, the server's request id. */
export default function ErrorAlert({ error, className }: { error: unknown; className?: string }) {
  const t = useT();
  if (!error) return null;
  const message = error instanceof ApiError ? error.message : t("Something went wrong.");
  const details =
    error instanceof ApiError && Array.isArray(error.body.details)
      ? (error.body.details as FieldError[])
      : [];
  const requestId = error instanceof ApiError ? error.body.request_id : undefined;

  return (
    <Alert tone="red" title={message} className={className}>
      {details.length > 0 && (
        <ul className="max-h-64 list-disc space-y-1 overflow-y-auto pl-5">
          {details.map((d, i) => (
            <li key={`${d.field}-${i}`}>
              <span className="font-medium">{d.field}</span> – {d.message}
            </li>
          ))}
        </ul>
      )}
      {requestId && (
        <p className="text-muted mt-2 text-xs">
          {t("Error code:")} {requestId}
        </p>
      )}
    </Alert>
  );
}
