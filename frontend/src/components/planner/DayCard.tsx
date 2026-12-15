"use client";

import { AlertTriangle } from "lucide-react";
import type { Day, TimetableBlock } from "@/lib/types";
import { courseColor, dayHasConflict } from "@/lib/timetable";
import { dayName } from "@/lib/format";
import CourseBlock from "./CourseBlock";
import { useT } from "@/lib/i18n";

interface DayCardProps {
  day: Day;
  blocks: TimetableBlock[];
  allCodes: string[];
  onSelectBlock?: (sectionId: number) => void;
}

/** "Monday · 2 classes", or a red card with "⚠ Conflict" when any class that day overlaps. */
export default function DayCard({ day, blocks, allCodes, onSelectBlock }: DayCardProps) {
  const t = useT();
  const conflict = dayHasConflict(blocks);
  return (
    <section
      aria-label={`${dayName(day)}${conflict ? t(", has a conflict") : ""}`}
      className={`rounded-2xl border p-3 xl:p-2 ${conflict ? "border-conflict-border bg-conflict-bg" : "border-border bg-page"}`}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1 xl:pt-1">
        <h3 className="text-ink font-semibold">{dayName(day)}</h3>
        {conflict ? (
          <span className="text-conflict inline-flex items-center gap-1 text-sm font-medium">
            <AlertTriangle aria-hidden="true" className="size-4" />
            {t("Conflict")}
          </span>
        ) : (
          <span className="text-muted text-sm">
            {blocks.length === 0
              ? t("Free")
              : t(blocks.length === 1 ? "{n} class" : "{n} classes", { n: blocks.length })}
          </span>
        )}
      </header>
      {blocks.length > 0 && (
        <ul className="flex flex-col gap-2">
          {blocks.map((b) => (
            <li key={`${b.section_id}-${b.start}`}>
              <CourseBlock
                block={b}
                day={day}
                color={courseColor(b.course, allCodes)}
                onSelect={onSelectBlock}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
