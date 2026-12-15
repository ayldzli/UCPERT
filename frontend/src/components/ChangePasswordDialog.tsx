"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import * as api from "@/lib/api";
import { ApiError, fieldErrors } from "@/lib/api";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Dialog from "@/components/Dialog";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";

/** POST /auth/password: current password + new password twice. Other devices are logged out; this one stays. */
export default function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [mismatch, setMismatch] = useState(false);
  const [ended, setEnded] = useState<number | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== repeat) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setBusy(true);
    setError(null);
    try {
      const result = await api.changePassword(current, next);
      setEnded(result.other_sessions_ended);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = fieldErrors(error);
  const rateLimited = error instanceof ApiError && error.status === 429;
  const otherError = error != null && !errors.current_password && !errors.new_password;

  if (ended !== null) {
    return (
      <Dialog title="Password changed" onClose={onClose}>
        <Alert tone="green">
          Your new password works from now on.{" "}
          {ended > 0
            ? `${ended} other ${ended === 1 ? "device was" : "devices were"} logged out.`
            : "No other devices were logged in."}
        </Alert>
        <div className="mt-4 flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Change password" onClose={onClose}>
      <p className="text-muted text-sm">Other devices are logged out; you stay logged in here.</p>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        {otherError && <ErrorAlert error={error} />}
        {rateLimited && error instanceof ApiError && error.retryAfter && (
          <Alert tone="amber">Try again in {error.retryAfter} seconds.</Alert>
        )}
        <TextField
          id="current-password"
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          error={errors.current_password}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <TextField
          id="new-password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, not a common password."
          value={next}
          error={errors.new_password}
          onChange={(e) => setNext(e.target.value)}
        />
        <TextField
          id="repeat-password"
          label="New password again"
          type="password"
          autoComplete="new-password"
          value={repeat}
          error={mismatch ? "The two new passwords are different." : undefined}
          onChange={(e) => setRepeat(e.target.value)}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !current || !next || !repeat}>
            {busy ? "Saving…" : "Change password"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
