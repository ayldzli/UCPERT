"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import Button from "@/components/Button";
import type { Alternative, ConflictPair, Day, SectionRef, Timetable } from "@/lib/types";
import { courseCode, dayName, formatDays, formatTimeRange } from "@/lib/format";
import { overlapFacts, uniqueCourses } from "@/lib/timetable";
import { t as tNow, useT } from "@/lib/i18n";

interface ResolveConflictCardProps {
  conflicts: ConflictPair[];
  alternatives: Alternative[];
  /** Server text when there is no alternative ("No other section of X fits your current plan."). */
  noAlternativesMessage?: string;
  /** Used to show each course's title and times. */
  timetable?: Timetable;
  busy?: boolean;
  onSwitch: (alternativeSectionId: number) => void;
  /** Only for a blocked Add (409): add the clashing section anyway. */
  onAddAnyway?: () => void;
  onCancel?: () => void;
  /** Heading level: the inline card is a section, the sheet already has a dialog label. */
  headingId?: string;
}

function joinDays(days: Day[]): string {
  const names = days.map(dayName);
  if (names.length <= 1) return names.join("");
  return tNow("{list} and {last}", {
    list: names.slice(0, -1).join(", "),
    last: names[names.length - 1],
  });
}

/** "⚠ Resolve a time conflict": what overlaps, and other sections that fit (Try another section). */
export default function ResolveConflictCard({
  conflicts,
  alternatives,
  noAlternativesMessage,
  timetable,
  busy = false,
  onSwitch,
  onAddAnyway,
  onCancel,
  headingId,
}: ResolveConflictCardProps) {
  const t = useT();
  const { minutes, days } = overlapFacts(conflicts);
  const planned = timetable ? uniqueCourses(timetable) : [];
  const refs: SectionRef[] = [];
  for (const c of conflicts) {
    for (const ref of [c.section_a, c.section_b]) {
      if (!refs.some((r) => r.id === ref.id)) refs.push(ref);
    }
  }

  function describe(ref: SectionRef) {
    const p = planned.find((x) => x.sectionId === ref.id);
    const title = p ? ` · ${p.title}` : "";
    const when = p?.meetings.length
      ? `${formatDays(p.meetings)} · ${formatTimeRange(p.meetings[0].start, p.meetings[0].end)}`
      : t("Section {s}", { s: ref.section });
    return { name: `${courseCode(ref.course)}${title}`, when };
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 id={headingId} className="text-ink flex items-center gap-2 text-xl">
        <AlertTriangle aria-hidden="true" className="text-conflict size-6" />
        {t("Resolve a time conflict")}
      </h2>
      <p className="text-muted">
        {t("These courses overlap for {n} minutes on {days}.", {
          n: minutes,
          days: joinDays(days),
        })}
      </p>
      <ul className="bg-conflict-bg flex flex-col gap-3 rounded-2xl p-4">
        {refs.map((ref) => {
          const d = describe(ref);
          return (
            <li key={ref.id}>
              <p className="text-ink">{d.name}</p>
              <p className="text-muted text-sm">{d.when}</p>
            </li>
          );
        })}
      </ul>

      <div>
        <p className="text-muted text-xs font-semibold tracking-wide uppercase">
          {t("Try another section")}
        </p>
        {alternatives.length === 0 ? (
          <p className="text-muted mt-2 text-sm">
            {noAlternativesMessage ?? t("No other section fits your current plan.")}
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {alternatives.map((a) => (
              <li key={a.section_id} className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-ink">
                    {courseCode(a.course)}–{a.section} · {formatDays(a.meetings)}
                    {a.meetings[0] &&
                      ` · ${formatTimeRange(a.meetings[0].start, a.meetings[0].end)}`}
                  </p>
                  <p className="text-muted text-sm">
                    {t("No conflicts")}
                    {a.available_seats != null &&
                      ` · ${t("{n} seats open", { n: a.available_seats })}`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSwitch(a.section_id)}
                  aria-label={t("Switch section to {code} section {s}", {
                    code: courseCode(a.course),
                    s: a.section,
                  })}
                  className="text-primary inline-flex min-h-11 items-center gap-1 font-medium hover:underline disabled:opacity-50"
                >
                  {t("Switch section")}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(onAddAnyway || onCancel) && (
        <div className="flex flex-wrap gap-3">
          {onAddAnyway && (
            <Button variant="danger" disabled={busy} onClick={onAddAnyway}>
              {t("Add anyway")}
            </Button>
          )}
          {onCancel && (
            <Button variant="secondary" disabled={busy} onClick={onCancel}>
              {t("Cancel")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
