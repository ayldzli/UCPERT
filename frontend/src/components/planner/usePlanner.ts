"use client";

import { useCallback, useEffect, useState } from "react";
import * as api from "@/lib/api";
import type { ConflictReport, Timetable } from "@/lib/types";

export interface PlannerData {
  timetable: Timetable;
  conflicts: ConflictReport;
  // Frontend B Step 23 adds `prerequisites: PrerequisiteReport | null` here (api.getPrerequisites, with
  // `.catch(() => null)`) together with the panel that shows it – not loaded before anything displays it.
}

/** Loads a plan's timetable and conflicts together; `refresh()` reloads them. */
export function usePlanner(planId: number | null) {
  const [data, setData] = useState<PlannerData | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Which plan the current data/error belong to; while it differs from planId the plan is loading.
  const [loadedId, setLoadedId] = useState<number | null>(null);

  const load = useCallback(async (id: number) => {
    const [timetable, conflicts] = await Promise.all([api.getTimetable(id), api.getConflicts(id)]);
    return { timetable, conflicts };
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
