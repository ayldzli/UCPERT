import { Scale } from "lucide-react";
import type { CreditLimits } from "@/lib/types";

/** Beyond the SRS: amber note when the plan's credits are outside the term's range. A warning, never a block. */
export default function CreditLimitBanner({
  limits,
  credits,
}: {
  limits: CreditLimits | null | undefined;
  credits: number;
}) {
  if (!limits || limits.status === "ok") return null;
  const over = limits.status === "over";
  return (
    <div
      role="status"
      className="border-warning-border bg-warning-bg text-ink flex items-start gap-3 rounded-2xl border p-4 text-sm"
    >
      <Scale aria-hidden="true" className="text-warning mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-medium">
          {over ? "More credits than this term allows" : "Fewer credits than this term needs"}
        </p>
        <p className="text-muted mt-0.5">
          {over
            ? `${credits} credits planned; the maximum is ${limits.max}. Remove a course or ask your advisor.`
            : `${credits} credits planned; the minimum is ${limits.min}. Add a course or ask your advisor.`}
        </p>
      </div>
    </div>
  );
}
