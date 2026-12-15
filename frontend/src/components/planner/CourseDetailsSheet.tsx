"use client";

import { AlertTriangle } from "lucide-react";
import Button from "@/components/Button";
import type { PlannedCourse } from "@/lib/timetable";
import { courseCode, dayName, formatTimeRange } from "@/lib/format";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n";

interface CourseDetailsSheetProps {
  course: PlannedCourse;
  busy: boolean;
  onRemove: () => void;
  onTryAnother?: () => void;
  onClose: () => void;
}

/** Tapping a class: all its meetings, conflict info, Remove from plan, Try another section. */
export default function CourseDetailsSheet({
  course,
  busy,
  onRemove,
  onTryAnother,
  onClose,
}: CourseDetailsSheetProps) {
  const t = useT();
  return (
    <Sheet title={`${courseCode(course.course)} ${course.title}`} onClose={onClose}>
      <div className="flex flex-col gap-4 pr-8">
        <div>
          <p className="text-muted text-sm font-semibold">
            {courseCode(course.course)} · Section {course.section}
          </p>
          <h2 className="text-ink text-xl">{course.title}</h2>
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {course.meetings.map((m) => (
            <li key={`${m.day}-${m.start}`} className="text-ink">
              {dayName(m.day)} · {formatTimeRange(m.start, m.end)}
              {m.location && <span className="text-muted"> · {m.location}</span>}
            </li>
          ))}
        </ul>
        {course.conflict && (
          <p className="text-conflict flex items-center gap-2 text-sm font-medium">
            <AlertTriangle aria-hidden="true" className="size-4" />
            {t("Conflict – this class overlaps another course in your plan.")}
          </p>
        )}
        {course.outdated && (
          <p className="text-warning text-sm">
            {t("From a curriculum you have replaced – remove it and add the course again.")}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" disabled={busy} onClick={onRemove}>
            {t("Remove from plan")}
          </Button>
          {course.conflict && onTryAnother && (
            <Button variant="secondary" disabled={busy} onClick={onTryAnother}>
              {t("Try another section")}
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
