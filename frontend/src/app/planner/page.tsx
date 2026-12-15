"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import EmptyState from "@/components/EmptyState";
import ErrorAlert from "@/components/ErrorAlert";
import RequireAuth from "@/components/RequireAuth";
import Spinner from "@/components/Spinner";
import * as api from "@/lib/api";
import { ApiError, isOverlapError } from "@/lib/api";
import type { Alternative, ConflictPair, PlanSummary } from "@/lib/types";
import { sectionToResolve, uniqueCourses } from "@/lib/timetable";
import CourseDetailsSheet from "@/components/planner/CourseDetailsSheet";
import CreatePlanCard from "@/components/planner/CreatePlanCard";
import FindCoursesCard from "@/components/planner/FindCoursesCard";
import PrerequisitePanel from "@/components/planner/PrerequisitePanel";
import ElectivePanel from "@/components/planner/ElectivePanel";
import PlanHeaderCard, { NEW_PLAN } from "@/components/planner/PlanHeaderCard";
import ResolveConflictCard from "@/components/planner/ResolveConflictCard";
import ScheduleCard from "@/components/planner/ScheduleCard";
import { DeletePlanDialog, RenamePlanDialog } from "@/components/planner/PlanDialogs";
import Sheet from "@/components/planner/Sheet";
import ShareWithAdvisor from "@/components/planner/ShareWithAdvisor";
import { usePlanner } from "@/components/planner/usePlanner";

/** A blocked Add (409 overlap): what clashes and which other sections would fit. */
interface BlockedAdd {
  sectionId: number;
  conflicts: ConflictPair[];
  alternatives: Alternative[];
}

/** Alternatives for a conflict that is already in the plan (inline card / "Try another section"). */
interface InlineResolve {
  sectionId: number;
  alternatives: Alternative[];
  message?: string;
}

export default function PlannerPage() {
  return (
    <RequireAuth role="student">
      <Suspense
        fallback={
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        }
      >
        <Planner />
      </Suspense>
    </RequireAuth>
  );
}

function Planner() {
  const router = useRouter();
  const params = useSearchParams();
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [plansError, setPlansError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);

  const loadPlans = useCallback(async () => {
    try {
      setPlans(await api.listPlans());
      setPlansError(null);
    } catch (e) {
      setPlansError(e);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .listPlans()
      .then((p) => {
        if (!cancelled) setPlans(p);
      })
      .catch((e) => {
        if (!cancelled) setPlansError(e);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const requested = Number(params.get("plan"));
  const planId =
    plans && plans.length > 0
      ? (plans.find((p) => p.id === requested)?.id ?? plans[0].id) // newest first
      : null;

  const selectPlan = (id: number) => router.replace(`/planner?plan=${id}`);

  if (plansError) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorAlert error={plansError} />
        <Button variant="secondary" className="self-start" onClick={loadPlans}>
          Retry
        </Button>
      </div>
    );
  }
  if (!plans) return <PlannerSkeleton />;
  if (plans.length === 0 || creating) {
    return (
      <CreatePlanCard
        onCancel={plans.length > 0 ? () => setCreating(false) : undefined}
        onCreated={async (plan) => {
          setCreating(false);
          await loadPlans();
          selectPlan(plan.id);
        }}
      />
    );
  }
  return (
    <PlanView
      key={planId!}
      planId={planId!}
      plans={plans}
      onPlansChanged={loadPlans}
      onPlanDeleted={async () => {
        await loadPlans();
        router.replace("/planner"); // the newest remaining plan, or "Create a plan" when none is left
      }}
      onSelectPlan={(id) => (id === NEW_PLAN ? setCreating(true) : selectPlan(id))}
    />
  );
}

function PlanView({
  planId,
  plans,
  onPlansChanged,
  onPlanDeleted,
  onSelectPlan,
}: {
  planId: number;
  plans: PlanSummary[];
  onPlanDeleted: () => void;
  onPlansChanged: () => void;
  onSelectPlan: (id: number | typeof NEW_PLAN) => void;
}) {
  const { data, error, loading, refresh } = usePlanner(planId);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [blocked, setBlocked] = useState<BlockedAdd | null>(null);
  const [inline, setInline] = useState<InlineResolve | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [planDialog, setPlanDialog] = useState<"rename" | "delete" | null>(null);
  const [sharing, setSharing] = useState(false);
  const resolveRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false); // stops double requests from fast double clicks

  const conflicts = useMemo(() => data?.conflicts.conflicts ?? [], [data]);
  const planned = useMemo(() => (data ? uniqueCourses(data.timetable) : []), [data]);
  const plannedIds = useMemo(() => new Set(planned.map((p) => p.sectionId)), [planned]);
  const plannedCodes = useMemo(() => new Set(planned.map((p) => p.course)), [planned]);
  const conflictIds = useMemo(
    () => new Set(conflicts.flatMap((c) => [c.section_a.id, c.section_b.id])),
    [conflicts],
  );
  const missingPrerequisiteCodes = useMemo(
    () =>
      new Set(
        (data?.prerequisites?.warnings ?? []).flatMap((warning) =>
          warning.course ? [warning.course] : [],
        ),
      ),
    [data],
  );
  // The section to offer alternatives for: the one the student picked, else the one added last.
  const resolveTarget =
    inline && conflictIds.has(inline.sectionId) ? inline.sectionId : sectionToResolve(conflicts);

  // Alternatives for the plan's own conflict (inline card), refreshed whenever the conflicts change.
  useEffect(() => {
    if (resolveTarget == null) return;
    let cancelled = false;
    api
      .getAlternatives(planId, resolveTarget)
      .then((r) => {
        if (!cancelled)
          setInline({ sectionId: resolveTarget, alternatives: r.alternatives, message: r.message });
      })
      .catch(() => {
        if (!cancelled) setInline({ sectionId: resolveTarget, alternatives: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [planId, resolveTarget, conflicts.length]);

  /** Runs one plan change at a time, then reloads the plan and the plan list (status badge). */
  async function run(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await action();
      await refresh();
      onPlansChanged();
    } catch (e) {
      setActionError(e);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function add(sectionId: number, force = false) {
    return run(async () => {
      try {
        await api.addSection(planId, sectionId, force);
        setBlocked(null);
      } catch (e) {
        if (isOverlapError(e)) {
          setBlocked({
            sectionId,
            conflicts: e.body.details.conflicts,
            alternatives: e.body.details.alternatives,
          });
          return;
        }
        throw e;
      }
    });
  }

  /** Remove the old section, add the new one; if the add fails, put the old one back. */
  function switchSection(oldId: number, newId: number) {
    return run(async () => {
      await api.removeSection(planId, oldId);
      try {
        await api.addSection(planId, newId);
      } catch (e) {
        await api.addSection(planId, oldId, true).catch(() => undefined);
        throw e;
      }
      setInline(null);
    });
  }

  if (loading || (!data && !error)) return <PlannerSkeleton />;
  if (error || !data) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <EmptyState
          title="Plan not found"
          text="It may have been deleted."
          action={{ href: "/planner", label: "Back to my plans" }}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <ErrorAlert error={error} />
        <Button variant="secondary" className="self-start" onClick={refresh}>
          Retry
        </Button>
      </div>
    );
  }

  const { timetable } = data;

  async function downloadCalendar(id: number, semester: string) {
    try {
      const file = await api.getPlanCalendar(id);
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = api.calendarFileName(semester);
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setActionError(e);
    }
  }
  const selectedCourse = planned.find((p) => p.sectionId === selected) ?? null;
  const showInline = inline != null && conflictIds.has(inline.sectionId);

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <PlanHeaderCard
          plans={plans}
          planId={planId}
          status={timetable.status}
          saving={busy}
          advisorComment={timetable.advisor_comment}
          onSelectPlan={onSelectPlan}
          onDownloadCalendar={() => void downloadCalendar(planId, timetable.semester)}
          onRename={() => setPlanDialog("rename")}
          onDelete={() => setPlanDialog("delete")}
          onReview={() => setSharing(true)}
        />
        {timetable.outdated_section_ids.length > 0 && timetable.message && (
          <Alert tone="amber" title="Outdated courses">
            {timetable.message}
          </Alert>
        )}
        {actionError != null && <ErrorAlert error={actionError} />}
        <ScheduleCard
          timetable={timetable}
          conflicts={conflicts}
          missingPrerequisiteCodes={missingPrerequisiteCodes}
          onSelectBlock={setSelected}
          onRemoveBlock={(id) => run(() => api.removeSection(planId, id))}
          onConflictDetails={() =>
            resolveRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        />
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <FindCoursesCard
          plannedIds={plannedIds}
          plannedCodes={plannedCodes}
          missingPrerequisiteCodes={missingPrerequisiteCodes}
          busy={busy}
          onAdd={(id) => add(id)}
        />
        <PrerequisitePanel report={data.prerequisites} />
        <ElectivePanel
          planId={planId}
          busy={busy}
          refreshKey={`${timetable.course_count}-${timetable.status}`}
          onAdd={(id) => add(id)}
        />
        {showInline && (
          <div ref={resolveRef} className="scroll-mt-4 print:hidden">
            <Card className="border-conflict-border">
              <section aria-labelledby="resolve-inline">
                <ResolveConflictCard
                  headingId="resolve-inline"
                  conflicts={conflicts.filter(
                    (c) =>
                      c.section_a.id === inline.sectionId || c.section_b.id === inline.sectionId,
                  )}
                  alternatives={inline.alternatives}
                  noAlternativesMessage={inline.message}
                  timetable={timetable}
                  busy={busy}
                  onSwitch={(newId) => switchSection(inline.sectionId, newId)}
                />
              </section>
            </Card>
          </div>
        )}
      </div>

      {planDialog === "rename" && (
        <RenamePlanDialog
          planId={planId}
          semester={timetable.semester}
          onRenamed={() => {
            void onPlansChanged();
            void refresh();
          }}
          onClose={() => setPlanDialog(null)}
        />
      )}
      {planDialog === "delete" && (
        <DeletePlanDialog
          planId={planId}
          semester={timetable.semester}
          onDeleted={onPlanDeleted}
          onClose={() => setPlanDialog(null)}
        />
      )}
      {sharing && (
        <Sheet title="Share with an advisor" onClose={() => setSharing(false)}>
          <ShareWithAdvisor planId={planId} onShared={() => void refresh()} />
        </Sheet>
      )}
      {blocked && (
        <Sheet title="Resolve a time conflict" onClose={() => setBlocked(null)}>
          <ResolveConflictCard
            conflicts={blocked.conflicts}
            alternatives={blocked.alternatives}
            timetable={timetable}
            busy={busy}
            onSwitch={(newId) => {
              setBlocked(null);
              add(newId);
            }}
            onAddAnyway={() => add(blocked.sectionId, true)}
            onCancel={() => setBlocked(null)}
          />
        </Sheet>
      )}

      {selectedCourse && (
        <CourseDetailsSheet
          course={selectedCourse}
          busy={busy}
          onClose={() => setSelected(null)}
          onRemove={() => {
            const id = selectedCourse.sectionId;
            setSelected(null);
            run(() => api.removeSection(planId, id));
          }}
          onTryAnother={() => {
            const id = selectedCourse.sectionId;
            setSelected(null);
            setInline({ sectionId: id, alternatives: [] });
            api
              .getAlternatives(planId, id)
              .then((r) =>
                setInline({ sectionId: id, alternatives: r.alternatives, message: r.message }),
              )
              .catch(() => undefined);
            setTimeout(() => resolveRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
          }}
        />
      )}
    </div>
  );
}

/** Grey placeholders in the shape of the real cards while the plan loads. */
function PlannerSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your plan">
      {[160, 420, 260].map((h) => (
        <div
          key={h}
          className="bg-card border-border animate-pulse rounded-2xl border"
          style={{ height: h }}
        >
          <div className="bg-page m-5 h-5 w-1/2 rounded" />
          <div className="bg-page mx-5 h-4 w-3/4 rounded" />
        </div>
      ))}
    </div>
  );
}
