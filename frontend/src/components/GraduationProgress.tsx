"use client";

import { useEffect, useId, useState } from "react";
import { CheckCircle2, Circle, CalendarCheck, RotateCcw } from "lucide-react";
import Alert from "@/components/Alert";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import { ApiError, graduationProgress, listPlans } from "@/lib/api";
import { courseCode } from "@/lib/format";
import type { GraduationProgress as Progress, PlanSummary, RequirementStatus } from "@/lib/types";

const STATUS: Record<RequirementStatus, { label: string; icon: typeof Circle; style: string }> = {
  done: { label: "Done", icon: CheckCircle2, style: "text-success" },
  planned: { label: "In plan", icon: CalendarCheck, style: "text-primary" },
  retake: { label: "Retake", icon: RotateCcw, style: "text-conflict" },
  remaining: { label: "Remaining", icon: Circle, style: "text-muted" },
};
const ORDER: RequirementStatus[] = ["retake", "remaining", "planned", "done"];

interface Loaded {
  key: string;
  data?: Progress;
  error?: unknown;
}

function Bar({
  label,
  done,
  planned,
  total,
}: {
  label: string;
  done: number;
  planned: number;
  total: number;
}) {
  const pct = (n: number) => `${Math.min(100, (100 * n) / Math.max(total, 1))}%`;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(done, total)}
      className="bg-page border-border flex h-3 overflow-hidden rounded-full border"
    >
      <div className="bg-success h-full" style={{ width: pct(done) }} />
      {/* Planned credits continue the bar in a lighter colour; the text beside it says the numbers too. */}
      <div
        className="bg-primary/50 h-full"
        style={{ width: pct(Math.min(planned, total - done)) }}
      />
    </div>
  );
}

/**
 * Graduation progress (beyond the SRS): credits, required courses and elective credits, from the
 * curriculum's graduation block and the completed courses; a chosen plan's courses count as "In plan".
 */
export default function GraduationProgress({ refreshKey }: { refreshKey: number }) {
  const ids = useId();
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [planId, setPlanId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${refreshKey}:${planId ?? ""}`;

  useEffect(() => {
    let active = true;
    listPlans()
      .then((p) => active && setPlans(p))
      .catch(() => undefined); // the picker is optional
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    graduationProgress(planId ?? undefined)
      .then((data) => active && setLoaded({ key, data }))
      .catch((error) => active && setLoaded({ key, error }));
    return () => {
      active = false;
    };
  }, [key, planId]);

  const loading = loaded?.key !== key;
  const data = loaded?.data;
  const noCurriculum = loaded?.error instanceof ApiError && loaded.error.status === 404;
  if (!loading && noCurriculum) return null; // "Active curriculum" already says nothing is uploaded

  const courses = data
    ? [...data.required.courses].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
    : [];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl">Graduation progress</h2>
        {plans.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor={`${ids}-plan`} className="text-muted text-sm">
              Count plan
            </label>
            <select
              id={`${ids}-plan`}
              value={planId ?? ""}
              onChange={(e) => setPlanId(e.target.value ? Number(e.target.value) : null)}
              className="border-border bg-card text-ink min-h-11 rounded-xl border px-3 text-sm font-medium"
            >
              <option value="">None</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.semester}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading && <Spinner />}
      {!loading && loaded?.error != null && <ErrorAlert error={loaded.error} />}
      {!loading && data && (
        <>
          {data.complete && (
            <Alert tone="green" title="All requirements met">
              Every required course and enough credits are done. Check with your advisor before
              applying to graduate.
            </Alert>
          )}

          {data.credits.total != null && (
            <section aria-labelledby={`${ids}-credits`} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id={`${ids}-credits`} className="text-ink font-medium">
                  Credits
                </h3>
                <p className="text-sm">
                  <span className="text-ink font-medium">
                    {data.credits.done} of {data.credits.total}
                  </span>{" "}
                  <span className="text-muted">
                    ({data.credits.percent}%)
                    {data.credits.planned > 0 && ` · +${data.credits.planned} in plan`}
                  </span>
                </p>
              </div>
              <Bar
                label="Credits done"
                done={data.credits.done}
                planned={data.credits.planned}
                total={data.credits.total}
              />
            </section>
          )}

          {data.electives.needed != null && (
            <section aria-labelledby={`${ids}-electives`} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id={`${ids}-electives`} className="text-ink font-medium">
                  Elective credits
                </h3>
                <p className="text-sm">
                  <span className="text-ink font-medium">
                    {data.electives.done} of {data.electives.needed}
                  </span>
                  {data.electives.planned > 0 && (
                    <span className="text-muted"> · +{data.electives.planned} in plan</span>
                  )}
                </p>
              </div>
              <Bar
                label="Elective credits done"
                done={data.electives.done}
                planned={data.electives.planned}
                total={data.electives.needed}
              />
            </section>
          )}

          <section aria-labelledby={`${ids}-required`} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id={`${ids}-required`} className="text-ink font-medium">
                Required courses
              </h3>
              <p className="text-muted text-sm">
                {data.required.done} of {data.required.courses.length} done
                {data.required.planned > 0 && ` · ${data.required.planned} in plan`}
                {data.required.retake > 0 && ` · ${data.required.retake} to retake`}
              </p>
            </div>
            <ul className="divide-border flex flex-col divide-y text-sm">
              {courses.map((c) => {
                const s = STATUS[c.status];
                const Icon = s.icon;
                return (
                  <li key={c.code} className="flex items-center gap-3 py-2">
                    <Icon aria-hidden="true" className={`size-4 shrink-0 ${s.style}`} />
                    <span className="min-w-0 flex-1">
                      <span className="text-ink font-medium">{courseCode(c.code)}</span>
                      {c.title && <span className="text-muted"> · {c.title}</span>}
                    </span>
                    <span className={`shrink-0 text-right ${s.style}`}>
                      {s.label}
                      {c.grade && (c.status === "done" || c.status === "retake") && ` (${c.grade})`}
                      {c.credits != null && (
                        <span className="text-muted block text-xs">{c.credits} cr</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {!data.defined_in_file && (
            <p className="text-muted text-sm">
              Your curriculum file has no graduation block, so its non-elective courses count as
              required. Add one to list your whole programme (see the template).
            </p>
          )}
        </>
      )}
    </Card>
  );
}
