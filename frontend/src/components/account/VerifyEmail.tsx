"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as api from "@/lib/api";
import { fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import Alert from "@/components/Alert";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";

/** /verify-email?token=…: confirms the address as soon as the page opens (once). */
export default function VerifyEmail({ token }: { token: string }) {
  const { user, refresh } = useAuth();
  const [state, setState] = useState<"working" | "done" | unknown>(token ? "working" : null);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // React strict mode runs effects twice in development
    started.current = true;
    api
      .verifyEmail(token)
      .then(() => {
        setState("done");
        void refresh();
      })
      .catch((e) => setState(e));
  }, [token, refresh]);

  const tokenError = state instanceof api.ApiError ? fieldErrors(state).token : undefined;

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-3xl">Confirm your email</h1>
      <div className="mt-6 flex flex-col gap-4">
        {state === "working" && <Spinner />}
        {state === "done" && (
          <Alert tone="green" title="Email address confirmed">
            Thank you – nothing else to do.
          </Alert>
        )}
        {(state === null || tokenError) && (
          <Alert tone="red" title="This link does not work">
            {tokenError ?? "The link is incomplete."}{" "}
            {user
              ? "You can send a new one from the reminder at the top of the page."
              : "Log in to send a new one."}
          </Alert>
        )}
        {state instanceof api.ApiError && !tokenError && <ErrorAlert error={state} />}
        {state !== "working" && (
          <Link
            href={user ? "/" : "/login"}
            className="text-primary text-sm underline underline-offset-2"
          >
            {user ? "Continue to UCPERT" : "Log in"}
          </Link>
        )}
      </div>
    </Card>
  );
}
