"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CircleAlert, Send } from "lucide-react";
import * as api from "@/lib/api";
import type { SharedPlan } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import PlanStatusBadge from "@/components/planner/PlanStatusBadge";
import ScheduleCard from "@/components/planner/ScheduleCard";

/**
 * A plan a student shared, read-only (Frontend B Step 29): timetable with conflicts, prerequisite warnings, and the
 * advisor's comment box (POST /shared/{token}/review marks the plan "Reviewed").
 */
export default function AdvisorReview({ token }: { token: string }) {
  const [plan, setPlan] = useState<SharedPlan | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<unknown>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getSharedPlan(token)
      .then((p) => {
        if (!active) return;
        setPlan(p);
        setComment(p.timetable.advisor_comment ?? "");
      })
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [token]);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSendError(null);
    try {
      const result = await api.submitReview(token, comment.trim());
      setPlan((p) => (p ? { ...p, timetable: { ...p.timetable, status: result.status } } : p));
      setSent(true);
    } catch (err) {
      setSendError(err);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Link
      href="/advisor"
      className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-medium"
    >
      <ArrowLeft aria-hidden="true" className="size-4" /> Advisor inbox
    </Link>
  );

  if (error != null) {
    return (
      <Card>
        {back}
        <ErrorAlert error={error} />
      </Card>
    );
  }
  if (!plan) {
    return (
      <Card className="flex justify-center">
        <Spinner />
      </Card>
    );
  }

  const { timetable } = plan;
  return (
    <>
      <Card className="flex flex-col gap-2">
        {back}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl">{plan.student.name}</h1>
          <PlanStatusBadge status={timetable.status} />
        </div>
        <p className="text-muted">
          {timetable.semester}
          {plan.student.student_number && ` · ${plan.student.student_number}`} ·{" "}
          {timetable.course_count} courses · {timetable.total_credits} credits
        </p>
      </Card>

      <ScheduleCard timetable={timetable} conflicts={plan.conflicts.conflicts} />

      <Card>
        <h2 className="text-xl">Prerequisites</h2>
        {plan.prerequisite_warnings.length === 0 ? (
          <p className="text-muted mt-2">Every prerequisite is met.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {plan.prerequisite_warnings.map((w) => (
              <li
                key={`${w.course}-${w.requires}`}
                className="border-conflict-border bg-conflict-bg text-ink flex gap-2 rounded-xl border p-3 text-sm"
              >
                <CircleAlert aria-hidden="true" className="text-conflict mt-0.5 size-4 shrink-0" />
                {w.message}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <form onSubmit={send} noValidate className="flex flex-col gap-3">
          <h2 className="text-xl">Your review</h2>
          <label htmlFor="review-comment" className="text-sm">
            Comment for {plan.student.name} (optional)
          </label>
          <textarea
            id="review-comment"
            value={comment}
            maxLength={2000}
            rows={4}
            onChange={(e) => {
              setComment(e.target.value);
              setSent(false);
            }}
            className="border-border bg-card text-ink focus-visible:outline-primary rounded-xl border p-3 text-base focus-visible:outline-2 md:text-sm"
          />
          {sendError != null && <ErrorAlert error={sendError} />}
          {sent && (
            <Alert tone="green" title="Review sent">
              The plan is marked Reviewed and the student sees your comment.
            </Alert>
          )}
          <div>
            <Button
              type="submit"
              disabled={busy}
              icon={<Send aria-hidden="true" className="size-4" />}
            >
              {busy ? "Sending…" : "Send review"}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
