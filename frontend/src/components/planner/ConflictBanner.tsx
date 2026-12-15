"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import type { ConflictPair, Day } from "@/lib/types";
import { courseCode, dayName, formatTimeRange } from "@/lib/format";
import { overlapFacts, plural, WEEK } from "@/lib/timetable";
import { useT } from "@/lib/i18n";

interface ConflictBannerProps {
  conflicts: ConflictPair[];
  onDetails?: () => void;
}

const SHORT_DAY: Record<Day, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

/** Red banner on top of the schedule. Hidden when the plan has no conflicts. */
export default function ConflictBanner({ conflicts, onDetails }: ConflictBannerProps) {
  const t = useT();
  if (conflicts.length === 0) return null;
  const pairs = new Set(conflicts.map((c) => [c.section_a.id, c.section_b.id].sort().join("-")));
  const first = conflicts[0];
  const sameSlot = conflicts.filter(
    (c) =>
      [c.section_a.id, c.section_b.id].sort().join("-") ===
        [first.section_a.id, first.section_b.id].sort().join("-") &&
      c.overlap_start === first.overlap_start &&
      c.overlap_end === first.overlap_end,
  );
  const days = WEEK.filter((d) => sameSlot.some((c) => c.day === d))
    .map((d) => t(SHORT_DAY[d]))
    .join(" & ");
  const { days: allDays } = overlapFacts(conflicts);

  return (
    <div
      role="alert"
      className="border-conflict-border bg-conflict-bg text-conflict flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
    >
      <span className="bg-conflict/10 flex size-10 shrink-0 items-center justify-center rounded-full">
        <AlertTriangle aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-base font-medium">
          {plural(pairs.size, "course conflict")} ·{" "}
          {plural(conflicts.length, "overlapping meeting")}
        </p>
        <p className="mt-1">
          {t("{a} and {b} overlap {days}, {time}. Choose another section before registering.", {
            a: courseCode(first.section_a.course),
            b: courseCode(first.section_b.course),
            days,
            time: formatTimeRange(first.overlap_start, first.overlap_end),
          })}
        </p>
        <p className="sr-only">
          {t("Days with conflicts: {days}.", { days: allDays.map(dayName).join(", ") })}
        </p>
      </div>
      {onDetails && (
        <button
          type="button"
          onClick={onDetails}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium hover:underline print:hidden"
        >
          {t("Conflict details")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}
