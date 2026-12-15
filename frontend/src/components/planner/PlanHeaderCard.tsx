"use client";

import { ArrowRight, CloudCheck, Download, Loader2 } from "lucide-react";
import Badge from "@/components/Badge";
import Button from "@/components/Button";
import Card from "@/components/Card";
import type { PlanStatus, PlanSummary } from "@/lib/types";

const STATUS_LABEL: Record<PlanStatus, string> = {
  empty: "Draft plan",
  valid_draft: "Draft plan",
  has_conflicts: "Has conflicts",
  shared: "Shared",
  reviewed: "Reviewed",
};

const STATUS_STYLE: Partial<Record<PlanStatus, string>> = {
  has_conflicts: "border-conflict-border bg-conflict-bg text-conflict",
  reviewed: "border-success-border bg-success-bg text-success",
  shared: "border-primary/30 bg-primary-soft text-primary",
};

export const NEW_PLAN = "new";

interface PlanHeaderCardProps {
  plans: PlanSummary[];
  planId: number;
  status: PlanStatus;
  saving: boolean;
  advisorComment: string | null;
  onSelectPlan: (planId: number | typeof NEW_PLAN) => void;
  /** "Review plan" (share with an advisor) – Frontend B Step 29; the button is hidden until it exists. */
  onReview?: () => void;
}

/** "Build your semester": status badge, save state, semester (plan) picker, Export plan. */
export default function PlanHeaderCard({
  plans,
  planId,
  status,
  saving,
  advisorComment,
  onSelectPlan,
  onReview,
}: PlanHeaderCardProps) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-ink text-3xl">Build your semester</h1>
        <Badge className={STATUS_STYLE[status] ?? ""}>{STATUS_LABEL[status]}</Badge>
      </div>
      <p className="text-muted text-lg">
        A little planning. A better week. Add courses and find your balance.
      </p>
      <p className="text-muted flex items-center gap-2 text-sm" role="status" aria-live="polite">
        {saving ? (
          <>
            <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Saving…
          </>
        ) : (
          <>
            <CloudCheck aria-hidden="true" className="size-4" /> All changes saved
          </>
        )}
      </p>
      {status === "reviewed" && advisorComment && (
        <div className="border-success-border bg-success-bg rounded-2xl border p-4 text-sm">
          <p className="text-success font-medium">Your advisor’s comment</p>
          <p className="text-ink mt-1 whitespace-pre-line">{advisorComment}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-3 print:hidden">
        <label className="sr-only" htmlFor="plan-picker">
          Semester plan
        </label>
        <select
          id="plan-picker"
          value={planId}
          onChange={(e) =>
            onSelectPlan(e.target.value === NEW_PLAN ? NEW_PLAN : Number(e.target.value))
          }
          className="border-border bg-card text-ink min-h-11 rounded-xl border px-4 text-sm font-medium"
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.semester}
            </option>
          ))}
          <option value={NEW_PLAN}>New plan…</option>
        </select>
        <Button
          variant="secondary"
          icon={<Download aria-hidden="true" className="size-4" />}
          onClick={() => window.print()}
        >
          Export plan
        </Button>
        {onReview && (
          <Button icon={<ArrowRight aria-hidden="true" className="size-4" />} onClick={onReview}>
            Review plan
          </Button>
        )}
      </div>
    </Card>
  );
}
