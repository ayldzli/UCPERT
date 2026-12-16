"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Send, UserX } from "lucide-react";
import * as api from "@/lib/api";
import { fieldErrors } from "@/lib/api";
import type { ShareLink, ShareResult } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import TextField from "@/components/TextField";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * "Share with an advisor" (Frontend B Step 29): send the plan to an advisor by email address, see who it is shared
 * with, stop sharing. The advisor finds it in their inbox at /advisor.
 */
export default function ShareWithAdvisor({
  planId,
  onShared,
}: {
  planId: number;
  /** Called after sharing or stopping, so the planner can reload the plan's status. */
  onShared?: () => void;
}) {
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<ShareResult | null>(null);

  useEffect(() => {
    let active = true;
    api
      .listShares(planId)
      .then((list) => active && setLinks(list))
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [planId]);

  async function reload() {
    setLinks(await api.listShares(planId));
    onShared?.();
  }

  async function share(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const result = await api.sharePlan(planId, email.trim());
      setDone(result);
      setEmail("");
      await reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function stop(token: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await api.revokeShare(planId, token);
      await reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = fieldErrors(error);

  return (
    <div className="flex flex-col gap-4 text-sm">
      <h2 className="pr-12 text-xl">Share with an advisor</h2>
      <p className="text-muted">
        Your advisor sees this plan – courses, conflicts and prerequisite warnings – and can leave a
        comment. You can stop sharing at any time.
      </p>

      <form onSubmit={share} noValidate className="flex flex-col gap-3">
        <TextField
          id="advisor-email"
          type="email"
          label="Advisor’s email"
          placeholder="hoca@yildiz.edu.tr"
          autoComplete="email"
          value={email}
          error={errors.advisor_email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div>
          <Button
            type="submit"
            disabled={busy || !email.trim()}
            icon={<Send aria-hidden="true" className="size-4" />}
          >
            {busy ? "Sharing…" : "Share plan"}
          </Button>
        </div>
      </form>

      {error != null && <ErrorAlert error={error} />}
      {done && (
        <Alert
          tone="green"
          title={
            done.already_shared
              ? `Already shared with ${done.advisor}`
              : `Shared with ${done.advisor}`
          }
        >
          {done.already_shared
            ? "It is still in their advisor inbox, marked for a new look."
            : "It is now in their advisor inbox."}{" "}
          You can also send them this link:{" "}
          <span className="break-all">
            {typeof window !== "undefined" ? window.location.origin : ""}/advisor/{done.share_token}
          </span>
        </Alert>
      )}

      <section aria-labelledby="shared-with-heading" className="flex flex-col gap-2">
        <h3 id="shared-with-heading" className="text-ink font-medium">
          Shared with
        </h3>
        {links === null && error == null && <Spinner />}
        {links?.length === 0 && <p className="text-muted">Nobody yet.</p>}
        {links && links.length > 0 && (
          <ul className="divide-border border-border divide-y rounded-2xl border">
            {links.map((link) => (
              <li key={link.share_token} className="flex items-center gap-3 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate font-medium">{link.advisor_name}</p>
                  <p className="text-muted truncate">
                    {link.advisor} · since {formatDate(link.shared_at)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => stop(link.share_token)}
                  aria-label={`Stop sharing with ${link.advisor_name}`}
                  icon={<UserX aria-hidden="true" className="size-4" />}
                >
                  Stop sharing
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
