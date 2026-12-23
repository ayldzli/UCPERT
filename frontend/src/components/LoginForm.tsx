"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { homePath } from "@/lib/routes";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";
import { useHydrated } from "@/lib/useHydrated";

export default function LoginForm() {
  const hydrated = useHydrated();
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // After too many wrong passwords the server answers 429 + Retry-After: lock the button meanwhile.
  const [waitSeconds, setWaitSeconds] = useState(0);

  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = setTimeout(() => setWaitSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds]);

  const canSubmit = email.trim() !== "" && password !== "" && !submitting && waitSeconds === 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      // Next.js keeps a visited page alive in the background: without this reset, coming back to /login after a
      // logout showed the previous user's email and password and a button stuck on "Logging in…".
      setEmail("");
      setPassword("");
      setSubmitting(false);
      router.push(homePath(user.role));
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.status === 429) setWaitSeconds(err.retryAfter ?? 60);
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-3xl">Log in</h1>
      <p className="text-muted mt-1">A little planning. A better week.</p>

      <form onSubmit={handleSubmit} className="mt-6" noValidate>
        <fieldset disabled={!hydrated} className="min-w-0 space-y-4">
          {error != null && <ErrorAlert error={error} />}
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="-mt-2 text-sm">
            <Link href="/forgot-password" className="text-primary underline underline-offset-2">
              Forgot password?
            </Link>
          </p>
          <Button type="submit" disabled={!canSubmit} className="w-full md:w-auto">
            {submitting
              ? "Logging in…"
              : waitSeconds > 0
                ? `Try again in ${waitSeconds}s`
                : "Log in"}
          </Button>
        </fieldset>
      </form>

      <p className="text-muted mt-6 text-sm">
        No account?{" "}
        <Link href="/register" className="text-primary underline underline-offset-2">
          Register
        </Link>
      </p>
    </Card>
  );
}
