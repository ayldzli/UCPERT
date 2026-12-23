"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import * as api from "@/lib/api";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";
import { useHydrated } from "@/lib/useHydrated";

/** /forgot-password: ask for a reset link. The answer is the same whether or not the account exists. */
export default function ForgotPasswordForm() {
  const hydrated = useHydrated();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const answer = await api.requestPasswordReset(email.trim());
      setMinutes(answer.expires_minutes ?? null);
      setSent(answer.message);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-3xl">Forgot your password?</h1>
      <p className="text-muted mt-1">We email you a link to choose a new one.</p>
      {sent ? (
        <div className="mt-6 flex flex-col gap-4">
          <Alert tone="green" title="Check your email">
            <span className="flex items-start gap-2">
              <MailCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {sent}{" "}
              {minutes
                ? `The link works once, for ${minutes} minutes.`
                : "The link works once and expires after a while."}
            </span>
          </Alert>
          <Link href="/login" className="text-primary text-sm underline underline-offset-2">
            Back to log in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-6">
          <fieldset disabled={!hydrated} className="min-w-0 space-y-4">
            {error != null && <ErrorAlert error={error} />}
            <TextField
              id="reset-email"
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" disabled={busy || !email.trim()} className="w-full md:w-auto">
              {busy ? "Sending…" : "Send reset link"}
            </Button>
            <p className="text-muted text-sm">
              Remembered it?{" "}
              <Link href="/login" className="text-primary underline underline-offset-2">
                Log in
              </Link>
            </p>
          </fieldset>
        </form>
      )}
    </Card>
  );
}
