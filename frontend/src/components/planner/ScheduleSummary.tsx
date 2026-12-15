import type { CreditLimits } from "@/lib/types";
import type { PlanSummaryNumbers } from "@/lib/timetable";
import { plural } from "@/lib/timetable";

/** "6 courses · 20 credits · 14.8 hrs / week" and the legend "Red = overlap". */
export default function ScheduleSummary({
  numbers,
  limits,
}: {
  numbers: PlanSummaryNumbers;
  /** Beyond the SRS: shown as "12–24 allowed" next to the credits. */
  limits?: CreditLimits | null;
}) {
  const range =
    limits && (limits.min !== null || limits.max !== null)
      ? limits.min !== null && limits.max !== null
        ? `${limits.min}–${limits.max} allowed`
        : limits.max !== null
          ? `max ${limits.max}`
          : `min ${limits.min}`
      : null;
  return (
    <div className="border-border flex flex-col gap-2 border-t pt-4 text-sm">
      <p className="text-ink flex flex-wrap gap-x-4 gap-y-1">
        <span>{plural(numbers.courses, "course")}</span>
        <span className={limits && limits.status !== "ok" ? "text-warning font-medium" : undefined}>
          {plural(numbers.credits, "credit")}
          {range && <span className="text-muted font-normal"> ({range})</span>}
        </span>
        <span>{numbers.hours} hrs / week</span>
      </p>
      <p className="text-muted flex items-center gap-2 text-xs">
        <span
          aria-hidden="true"
          className="border-conflict bg-conflict-bg inline-block size-3 rounded-sm border"
        />
        Red = overlap (always marked “Conflict”)
      </p>
    </div>
  );
}
