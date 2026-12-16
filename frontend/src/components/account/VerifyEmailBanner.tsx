"use client";

import { useState } from "react";
import { MailWarning } from "lucide-react";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import Button from "@/components/Button";

/** Reminder under the header while the logged-in user's email address is not confirmed (beyond the SRS). */
export default function VerifyEmailBanner() {
  const { user } = useAuth();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "wait" | "error">("idle");
  const [wait, setWait] = useState(0);

  if (!user || user.email_verified !== false) return null;

  async function resend() {
    setState("sending");
    try {
      await api.resendVerification();
      setState("sent");
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        setWait(e.retryAfter ?? 60);
        setState("wait");
      } else {
        setState("error");
      }
    }
  }

  return (
    <div
      role="region"
      aria-label="Email confirmation"
      className="border-warning-border bg-warning-bg text-ink flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm print:hidden"
    >
      <MailWarning aria-hidden="true" className="text-warning size-5 shrink-0" />
      <p className="min-w-0 flex-1 basis-52">
        Please confirm your email address – we sent a link to{" "}
        <strong className="break-all">{user.email}</strong>.
        <span role="status" className="block">
          {state === "sent" && "Sent – check your inbox."}
          {state === "wait" && `An email was just sent. Try again in ${wait} seconds.`}
          {state === "error" && "Could not send the email. Please try again later."}
        </span>
      </p>
      <Button variant="secondary" disabled={state === "sending"} onClick={resend}>
        {state === "sending" ? "Sending…" : "Send again"}
      </Button>
    </div>
  );
}
