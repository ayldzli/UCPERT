import { AlertTriangle } from "lucide-react";
import type { Day, TimetableBlock } from "@/lib/types";
import type { CourseColor } from "@/lib/timetable";
import { courseCode, dayName, formatTimeRange } from "@/lib/format";
import { BLOCK_STYLES } from "./colors";

interface CourseBlockProps {
  block: TimetableBlock;
  day: Day;
  color: CourseColor;
  prerequisiteMissing?: boolean;
  /** Opens the course details. Without it the block is read-only (advisor view). */
  onSelect?: (sectionId: number) => void;
}

/** One class in a day card: code, title, time, section/location. Red with ⚠ when it conflicts. */
export default function CourseBlock({
  block,
  day,
  color,
  prerequisiteMissing = false,
  onSelect,
}: CourseBlockProps) {
  const style = BLOCK_STYLES[block.conflict ? "conflict" : color];
  const time = formatTimeRange(block.start, block.end);
  const place = block.location ?? `Section ${block.section}`;
  // Starts with exactly the visible text (axe "label-content-name-mismatch", WCAG 2.5.3), then adds
  // what only the colours and the column show: the day and the conflict.
  const visible = `${courseCode(block.course)} ${block.title} ${time} ${place}${block.outdated ? " · Outdated" : ""}`;
  const label =
    `${visible}, ${dayName(day)}` +
    (block.conflict ? ", conflict" : "") +
    (prerequisiteMissing ? ", prerequisite missing" : "") +
    (block.outdated ? ", from a replaced curriculum" : "");
  const content = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide">{courseCode(block.course)}</span>
        {block.conflict && (
          <AlertTriangle
            aria-hidden="true"
            className="size-4 shrink-0"
            data-testid="conflict-icon"
          />
        )}
      </span>{" "}
      <span className="mt-1 block font-medium xl:text-[13px] xl:leading-snug">{block.title}</span>{" "}
      <span className="mt-1 block text-sm xl:text-xs">{time}</span>{" "}
      <span className="mt-1 block text-xs">
        {place}
        {block.outdated && " · Outdated"}
      </span>
      {prerequisiteMissing && (
        <span className="text-warning mt-1 block text-xs font-medium">Prerequisite missing</span>
      )}
    </>
  );
  const className = `block w-full min-w-0 rounded-xl border p-3 text-left break-words hyphens-auto xl:p-2 ${style}`;
  if (!onSelect) {
    return (
      <div className={className} aria-label={label} role="group">
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`${className} focus-visible:outline-primary transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2`}
      aria-label={label}
      onClick={() => onSelect(block.section_id)}
    >
      {content}
    </button>
  );
}
