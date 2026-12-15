import Badge from "@/components/Badge";
import type { PlanStatus } from "@/lib/types";

export const STATUS_LABEL: Record<PlanStatus, string> = {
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

/** A plan's status as a badge, the same on the planner and in the advisor's pages. */
export default function PlanStatusBadge({ status }: { status: PlanStatus }) {
  return <Badge className={STATUS_STYLE[status] ?? ""}>{STATUS_LABEL[status]}</Badge>;
}
