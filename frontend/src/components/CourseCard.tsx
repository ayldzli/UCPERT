"use client";

import type { ReactNode } from "react";
import { Clock } from "lucide-react";
import { courseCode, formatMeetings, seatsLabel } from "@/lib/format";
import type { Course, Section } from "@/lib/types";
import Badge from "@/components/Badge";
import { useT } from "@/lib/i18n";

interface CourseCardProps {
  course: Course;
  /** Lets the planner put an "Add" button into each section row. */
  renderSectionAction?: (section: Section, course: Course) => ReactNode;
}

function SectionRow({
  section,
  course,
  renderSectionAction,
}: {
  section: Section;
  course: Course;
  renderSectionAction?: CourseCardProps["renderSectionAction"];
}) {
  const t = useT();
  const seats = seatsLabel(section.available_seats);
  const locations = [...new Set(section.meetings.map((m) => m.location).filter(Boolean))];

  return (
    <li className="border-border flex items-end justify-between gap-3 border-t pt-3">
      <div className="min-w-0 space-y-0.5 text-sm">
        {section.time_unavailable ? (
          <p className="text-warning flex items-center gap-1.5">
            <Clock aria-hidden="true" className="size-4 shrink-0" />
            {t("Time not published")}
          </p>
        ) : (
          <p>{formatMeetings(section.meetings)}</p>
        )}
        <p className="text-muted">
          {t("Section {s}", { s: section.section })}
          {section.instructor ? ` · ${section.instructor}` : ""}
          {locations.length > 0 ? ` · ${locations.join(", ")}` : ""}
        </p>
        {seats && (
          <p className={section.available_seats === 0 ? "text-conflict" : "text-muted"}>{seats}</p>
        )}
      </div>
      {renderSectionAction && (
        <div className="shrink-0">{renderSectionAction(section, course)}</div>
      )}
    </li>
  );
}

export default function CourseCard({ course, renderSectionAction }: CourseCardProps) {
  const t = useT();
  const prerequisites = course.prerequisites.map((p) => courseCode(p.code));

  return (
    <article className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted text-sm">{courseCode(course.code)}</p>
        {course.credits !== null && (
          <p className="text-muted text-sm">
            {t(course.credits === 1 ? "{n} credit" : "{n} credits", { n: course.credits })}
          </p>
        )}
      </div>

      <div>
        <h2 className="text-lg leading-snug">{course.title}</h2>
        {(course.is_elective || prerequisites.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {course.is_elective && (
              <Badge>
                {course.category
                  ? t("Elective · {category}", { category: course.category })
                  : t("Elective")}
              </Badge>
            )}
            {prerequisites.length > 0 && (
              <span className="text-muted text-sm">
                {t("Requires {list}", { list: prerequisites.join(", ") })}
              </span>
            )}
          </div>
        )}
      </div>

      {course.sections.length > 0 && (
        <ul className="space-y-3">
          {course.sections.map((section) => (
            <SectionRow
              key={section.id}
              section={section}
              course={course}
              renderSectionAction={renderSectionAction}
            />
          ))}
        </ul>
      )}
    </article>
  );
}
