import { AlertTriangle } from "lucide-react";
import type { Day, TimetableBlock } from "@/lib/types";
import type { CourseColor } from "@/lib/timetable";
import { courseCode, dayName, formatTimeRange } from "@/lib/format";
import { BLOCK_STYLES } from "./colors";

interface CourseBlockProps {
  block: TimetableBlock;
  day: Day;
  color: CourseColor;
  /** Opens the course details. Without it the block is read-only (advisor view). */
  onSelect?: (sectionId: number) => void;
}

/** One class in a day card: code, title, time, section/location. Red with ⚠ when it conflicts. */
export default function CourseBlock({ block, day, color, onSelect }: CourseBlockProps) {
  const style = BLOCK_STYLES[block.conflict ? "conflict" : color];
  const time = formatTimeRange(block.start, block.end);
  const label =
    `${courseCode(block.course)} ${block.title}, ${dayName(day)} ${time}, section ${block.section}` +
    (block.location ? `, ${block.location}` : "") +
    (block.conflict ? ", conflict" : "") +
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
      </span>
      <span className="mt-1 block font-medium xl:text-sm">{block.title}</span>
      <span className="mt-1 block text-sm xl:text-xs">{time}</span>
      <span className="mt-1 block text-xs opacity-80">
        {block.location ?? `Section ${block.section}`}
        {block.outdated && " · Outdated"}
      </span>
    </>
  );
  const className = `block w-full min-w-0 rounded-xl border p-3 text-left break-words hyphens-auto xl:p-2.5 ${style}`;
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
