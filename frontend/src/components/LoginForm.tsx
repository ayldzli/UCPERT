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
import { useT } from "@/lib/i18n";

export default function LoginForm() {
  const t = useT();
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
      router.push(homePath(user.role));
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.status === 429) setWaitSeconds(err.retryAfter ?? 60);
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-3xl">{t("Log in")}</h1>
      <p className="text-muted mt-1">{t("A little planning. A better week.")}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {error != null && <ErrorAlert error={error} />}
        <TextField
          id="email"
          label={t("Email")}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          id="password"
          label={t("Password")}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" disabled={!canSubmit} className="w-full md:w-auto">
          {submitting
            ? t("Logging in…")
            : waitSeconds > 0
              ? t("Try again in {n}s", { n: waitSeconds })
              : t("Log in")}
        </Button>
      </form>

      <p className="text-muted mt-6 text-sm">
        {t("No account?")}{" "}
        <Link href="/register" className="text-primary underline underline-offset-2">
          {t("Register")}
        </Link>
      </p>
    </Card>
  );
}
