"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import * as api from "@/lib/api";
import { fieldErrors } from "@/lib/api";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";
import { useHydrated } from "@/lib/useHydrated";

/** /reset-password?token=…: choose a new password with the emailed one-time link. */
export default function ResetPasswordForm({ token }: { token: string }) {
  const hydrated = useHydrated();
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);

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
      await api.confirmPasswordReset(token, next);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = fieldErrors(error);
  const badLink = !token || Boolean(errors.token);

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-3xl">Choose a new password</h1>
      {done ? (
        <div className="mt-6 flex flex-col gap-4">
          <Alert tone="green" title="Password changed">
            You were logged out everywhere. Log in with your new password.
          </Alert>
          <Link
            href="/login"
            className="bg-primary inline-flex min-h-11 items-center self-start rounded-xl px-5 font-medium text-white"
          >
            Log in
          </Link>
        </div>
      ) : badLink ? (
        <div className="mt-6 flex flex-col gap-4">
          <Alert tone="red" title="This link does not work">
            {errors.token ?? "The link is incomplete."} Reset links work only once and expire after
            a while.
          </Alert>
          <Link
            href="/forgot-password"
            className="text-primary text-sm underline underline-offset-2"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-6">
          <fieldset disabled={!hydrated} className="min-w-0 space-y-4">
            {error != null && !errors.new_password && <ErrorAlert error={error} />}
            <TextField
              id="reset-new-password"
              label="New password"
              type="password"
              autoComplete="new-password"
              hint="At least 8 characters, not a common password."
              value={next}
              error={errors.new_password}
              onChange={(e) => setNext(e.target.value)}
            />
            <TextField
              id="reset-repeat-password"
              label="New password again"
              type="password"
              autoComplete="new-password"
              value={repeat}
              error={mismatch ? "The two new passwords are different." : undefined}
              onChange={(e) => setRepeat(e.target.value)}
            />
            <Button type="submit" disabled={busy || !next || !repeat} className="w-full md:w-auto">
              {busy ? "Saving…" : "Set new password"}
            </Button>
          </fieldset>
        </form>
      )}
    </Card>
  );
}
