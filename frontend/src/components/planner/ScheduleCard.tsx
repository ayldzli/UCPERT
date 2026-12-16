"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import Card from "@/components/Card";
import EmptyState from "@/components/EmptyState";
import type { ConflictPair, Timetable } from "@/lib/types";
import { courseCode, formatDays, formatTimeRange } from "@/lib/format";
import {
  blocksOf,
  courseColor,
  planCourseCodes,
  summary,
  uniqueCourses,
  visibleDays,
} from "@/lib/timetable";
import ConflictBanner from "./ConflictBanner";
import DayCard from "./DayCard";
import ScheduleSummary from "./ScheduleSummary";
import TimeUnavailableNote from "./TimeUnavailableNote";
import { BLOCK_STYLES } from "./colors";

interface ScheduleCardProps {
  timetable: Timetable;
  conflicts: ConflictPair[];
  missingPrerequisiteCodes?: Set<string>;
  onSelectBlock?: (sectionId: number) => void;
  onRemoveBlock?: (sectionId: number) => void;
  /** A change is being saved: the Remove buttons wait, so a double click cannot send two deletes. */
  busy?: boolean;
  onConflictDetails?: () => void;
}

type View = "week" | "list";

/** "Weekly schedule": conflict banner, one card per day (Week) or one row per course (List), summary. */
export default function ScheduleCard({
  timetable,
  conflicts,
  missingPrerequisiteCodes,
  onSelectBlock,
  onRemoveBlock,
  busy = false,
  onConflictDetails,
}: ScheduleCardProps) {
  const [view, setView] = useState<View>("week");
  const codes = planCourseCodes(timetable);
  const empty = timetable.course_count === 0 && timetable.time_unavailable.length === 0;

  return (
    <Card className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-ink text-xl">Weekly schedule</h2>
          <p className="text-muted text-sm">{timetable.semester}</p>
        </div>
        <div
          role="group"
          aria-label="Schedule view"
          className="bg-page flex rounded-xl p-1 print:hidden"
        >
          {(["week", "list"] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className="text-muted aria-pressed:bg-card aria-pressed:text-ink min-h-9 rounded-lg px-4 text-sm font-medium aria-pressed:shadow-sm"
            >
              {v === "week" ? "Week" : "List"}
            </button>
          ))}
        </div>
      </header>

      <ConflictBanner conflicts={conflicts} onDetails={onConflictDetails} />

      {empty ? (
        <EmptyState
          title="Add courses to build your week"
          text="Search below and tap “+ Add” – your classes appear here, one card per day."
        />
      ) : view === "week" ? (
        <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start lg:grid-cols-3 xl:grid-cols-5 xl:gap-2">
          {visibleDays(timetable).map((day) => (
            <DayCard
              key={day}
              day={day}
              blocks={blocksOf(timetable, day)}
              allCodes={codes}
              missingPrerequisiteCodes={missingPrerequisiteCodes}
              onSelectBlock={onSelectBlock}
            />
          ))}
        </div>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Courses in this plan">
          {uniqueCourses(timetable).map((c) => (
            <li key={c.sectionId}>
              <div
                className={`flex items-center gap-2 rounded-xl border p-2 ${BLOCK_STYLES[c.conflict ? "conflict" : courseColor(c.course, codes)]}`}
              >
                <button
                  type="button"
                  disabled={!onSelectBlock}
                  onClick={() => onSelectBlock?.(c.sectionId)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3 p-1 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold">
                      {courseCode(c.course)} · Section {c.section}
                    </span>
                    <span className="block font-medium">{c.title}</span>
                    <span className="block text-sm">
                      {formatDays(c.meetings)} ·{" "}
                      {formatTimeRange(c.meetings[0].start, c.meetings[0].end)}
                    </span>
                    {missingPrerequisiteCodes?.has(c.course) && (
                      <span className="text-warning block text-sm font-medium">
                        Prerequisite missing
                      </span>
                    )}
                  </span>
                  {c.conflict && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium">
                      <AlertTriangle aria-hidden="true" className="size-4" />
                      Conflict
                    </span>
                  )}
                </button>
                {onRemoveBlock && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRemoveBlock(c.sectionId)}
                    aria-label={`Remove ${courseCode(c.course)}`}
                    className="text-conflict min-h-11 shrink-0 rounded-lg px-3 text-sm font-medium hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <TimeUnavailableNote messages={timetable.time_unavailable} />
      {!empty && <ScheduleSummary numbers={summary(timetable, conflicts)} />}
    </Card>
  );
}
