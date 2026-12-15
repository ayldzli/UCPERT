"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { ApiError, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";
import { useT } from "@/lib/i18n";

/** Confirmation dialog for DELETE /auth/me: says what is deleted, asks for the current password. */
export default function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { deleteAccount } = useAuth();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await deleteAccount(password);
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  // Escape closes; Tab stays inside the dialog.
  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      onClose();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled])",
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // 403 = wrong password (field error under the input); 429 = too many tries (message + wait time).
  const passwordError = fieldErrors(error).password;
  const rateLimited = error instanceof ApiError && error.status === 429;
  const otherError = error != null && !passwordError;

  return (
    <div
      className="bg-ink/40 fixed inset-0 z-20 flex items-end justify-center p-4 sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        onKeyDown={handleKeyDown}
        className="rounded-card bg-card max-h-full w-full max-w-md overflow-y-auto p-6"
      >
        <h2 id="delete-account-title" className="text-2xl">
          {t("Delete your account?")}
        </h2>
        <p className="text-muted mt-2 text-sm">
          {t(
            "This permanently deletes your account and everything it owns: your curricula and courses, completed courses, plans, share links and all sessions. This cannot be undone.",
          )}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {otherError && <ErrorAlert error={error} />}
          {rateLimited && error instanceof ApiError && error.retryAfter && (
            <Alert tone="amber">{t("Try again in {n} seconds.", { n: error.retryAfter })}</Alert>
          )}
          <TextField
            id="delete-password"
            label={t("Current password")}
            type="password"
            autoComplete="current-password"
            value={password}
            error={passwordError}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" variant="danger" disabled={!password || submitting}>
              {submitting ? t("Deleting…") : t("Delete account")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
