"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Card from "@/components/Card";
import type { PrerequisiteReport } from "@/lib/types";
import { courseCode } from "@/lib/format";

interface PrerequisitePanelProps {
  report: PrerequisiteReport | null;
}

/** "Prerequisites": clear success or one warning per unmet course requirement. */
export default function PrerequisitePanel({ report }: PrerequisitePanelProps) {
  if (!report) return null;

  return (
    <Card className="flex flex-col gap-3 print:hidden">
      <h2 className="text-ink text-xl">Prerequisites</h2>
      {report.all_met || report.warnings.length === 0 ? (
        <p className="text-success flex items-center gap-2 font-medium">
          <CheckCircle2 aria-hidden="true" className="size-5" />
          All prerequisites met
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {report.warnings.map((warning) => (
            <li
              key={`${warning.course}-${warning.requires}`}
              className="border-warning-border bg-warning-bg flex items-start gap-2 rounded-2xl border p-3"
            >
              <AlertTriangle aria-hidden="true" className="text-warning mt-0.5 size-5 shrink-0" />
              <div>
                <p className="text-ink text-sm font-semibold">
                  {courseCode(warning.course)} · {courseCode(warning.requires)} required
                </p>
                <p className="text-muted text-sm">{warning.message}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
