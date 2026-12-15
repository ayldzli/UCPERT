"use client";

import { useCallback, useEffect, useState } from "react";
import * as api from "@/lib/api";
import type { ConflictReport, PrerequisiteReport, Timetable } from "@/lib/types";

export interface PlannerData {
  timetable: Timetable;
  conflicts: ConflictReport;
  prerequisites: PrerequisiteReport | null;
}

/** Loads a plan's timetable, conflicts and prerequisite warnings together; `refresh()` reloads them. */
export function usePlanner(planId: number | null) {
  const [data, setData] = useState<PlannerData | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Which plan the current data/error belong to; while it differs from planId the plan is loading.
  const [loadedId, setLoadedId] = useState<number | null>(null);

  const load = useCallback(async (id: number) => {
    const [timetable, conflicts, prerequisites] = await Promise.all([
      api.getTimetable(id),
      api.getConflicts(id),
      api.getPrerequisites(id).catch(() => null), // a warning panel must never break the planner
    ]);
    return { timetable, conflicts, prerequisites };
  }, []);

  const refresh = useCallback(async () => {
    if (planId == null) return;
    try {
      setData(await load(planId));
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [planId, load]);

  useEffect(() => {
    if (planId == null) return;
    let cancelled = false;
    load(planId)
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e);
      })
      .finally(() => {
        if (!cancelled) setLoadedId(planId);
      });
    return () => {
      cancelled = true;
    };
  }, [planId, load]);

  const loading = planId != null && loadedId !== planId;
  return { data: loading ? null : data, error: loading ? null : error, loading, refresh };
}
