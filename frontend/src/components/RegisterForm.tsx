"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { ApiError, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { afterSignupPath } from "@/lib/routes";
import type { RegisterRequest } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";
import { useHydrated } from "@/lib/useHydrated";

// Fields that have an input on this form; any other field error is shown at the top instead.
const SHOWN_FIELDS = ["full_name", "email", "password", "student_number", "department"];

export default function RegisterForm() {
  const hydrated = useHydrated();
  const { login } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [studentNumber, setStudentNumber] = useState("");
  const [department, setDepartment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [loginFailed, setLoginFailed] = useState(false);

  const canSubmit = fullName.trim() !== "" && email.trim() !== "" && password !== "" && !submitting;
  const errors = fieldErrors(error);

  // 400/403 → messages under their inputs. Everything else (409 e-mail taken, network, …) → top.
  const unmatchedField =
    error instanceof ApiError &&
    Array.isArray(error.body.details) &&
    error.body.details.some((d) => !SHOWN_FIELDS.includes(d.field));
  const showTopError =
    error != null &&
    (!(error instanceof ApiError) ||
      (error.status !== 400 && error.status !== 403) ||
      unmatchedField ||
      Object.keys(errors).length === 0);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    setLoginFailed(false);

    const body: RegisterRequest = {
      full_name: fullName.trim(),
      email: email.trim(),
      password,
    };
    if (studentNumber.trim()) body.student_number = studentNumber.trim();
    if (department.trim()) body.department = department.trim();

    try {
      await api.register(body);
    } catch (err) {
      setError(err);
      setSubmitting(false);
      return;
    }

    // 201 → log the new user in and continue with the curriculum upload.
    try {
      const user = await login(body.email, password);
      // Reset like LoginForm: Next.js keeps visited pages alive, so a later visit to /register must start empty.
      setFullName("");
      setEmail("");
      setPassword("");
      setStudentNumber("");
      setDepartment("");
      setSubmitting(false);
      router.push(afterSignupPath(user.role));
    } catch {
      setLoginFailed(true);
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-3xl">Create your account</h1>
      <p className="text-muted mt-1">A little planning. A better week.</p>

      <form onSubmit={handleSubmit} className="mt-6" noValidate>
        <fieldset disabled={!hydrated} className="min-w-0 space-y-4">
          {showTopError && <ErrorAlert error={error} />}
          {loginFailed && (
            <Alert tone="amber" title="Your account was created">
              Logging in automatically did not work. Please{" "}
              <Link href="/login" className="text-primary underline underline-offset-2">
                log in
              </Link>{" "}
              with your new password.
            </Alert>
          )}
          <TextField
            id="full_name"
            label="Full name"
            autoComplete="name"
            value={fullName}
            error={errors.full_name}
            onChange={(e) => setFullName(e.target.value)}
          />
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            error={errors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            value={password}
            error={errors.password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <TextField
            id="student_number"
            label="Student number"
            optional
            inputMode="numeric"
            value={studentNumber}
            error={errors.student_number}
            onChange={(e) => setStudentNumber(e.target.value)}
          />
          <TextField
            id="department"
            label="Department"
            optional
            value={department}
            error={errors.department}
            onChange={(e) => setDepartment(e.target.value)}
          />
          <Button type="submit" disabled={!canSubmit} className="w-full md:w-auto">
            {submitting ? "Creating account…" : "Create account"}
          </Button>
        </fieldset>
      </form>

      <p className="text-muted mt-6 text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-primary underline underline-offset-2">
          Log in
        </Link>
      </p>
    </Card>
  );
}
