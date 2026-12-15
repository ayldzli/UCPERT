"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ApiError, activeCurriculum, selectCatalog } from "@/lib/api";
import type { ActiveCurriculum as ActiveCurriculumData } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";

interface Loaded {
  key: number;
  data?: ActiveCurriculumData;
  error?: unknown;
}

/**
 * The curriculum the student is currently planning with (GET /curriculum/active). For a department curriculum it
 * shows where it came from and, when the admin has published a newer version, offers to switch to it.
 */
export default function ActiveCurriculum({
  refreshKey,
  onChanged,
}: {
  refreshKey: number;
  /** Called after the student updates to a newer department curriculum. */
  onChanged?: () => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<unknown>(null);

  async function update(catalogId: number) {
    setUpdating(true);
    setUpdateError(null);
    try {
      await selectCatalog(catalogId);
      onChanged?.();
    } catch (e) {
      setUpdateError(e);
    } finally {
      setUpdating(false);
    }
  }

  useEffect(() => {
    let active = true;
    activeCurriculum()
      .then((data) => active && setLoaded({ key: refreshKey, data }))
      .catch((error) => active && setLoaded({ key: refreshKey, error }));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const loading = loaded?.key !== refreshKey;
  const notUploaded = loaded?.error instanceof ApiError && loaded.error.status === 404;
  const catalog = loaded?.data?.catalog ?? null;

  return (
    <Card>
      <h2 className="text-xl">Active curriculum</h2>
      <div className="mt-3 text-sm">
        {loading && <Spinner />}
        {!loading && notUploaded && (
          <p className="text-muted">No curriculum chosen or uploaded yet.</p>
        )}
        {!loading && loaded?.error != null && !notUploaded && <ErrorAlert error={loaded.error} />}
        {!loading && loaded?.data && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-muted">
              {loaded.data.format === "CATALOG" ? "Department" : "File"}
            </dt>
            <dd className="min-w-0 break-words">{loaded.data.filename}</dd>
            <dt className="text-muted">Programme</dt>
            <dd>{loaded.data.program}</dd>
            <dt className="text-muted">Courses</dt>
            <dd>{loaded.data.course_count}</dd>
            <dt className="text-muted">{loaded.data.format === "CATALOG" ? "Source" : "Format"}</dt>
            <dd className="min-w-0 break-words">
              {loaded.data.format === "CATALOG"
                ? catalog && !catalog.removed
                  ? catalog.source
                  : "Shared department curriculum"
                : loaded.data.format}
            </dd>
          </dl>
        )}
        {!loading && catalog && !catalog.removed && catalog.update_available && (
          <Alert tone="amber" title="A newer version is available" className="mt-4">
            <p>
              The department curriculum was updated after you chose it. Plans keep working, but
              courses that changed are marked outdated after you switch.
            </p>
            <Button
              variant="secondary"
              className="mt-3"
              icon={<RefreshCw aria-hidden="true" className="size-4" />}
              disabled={updating}
              onClick={() => update(catalog.id)}
            >
              {updating ? "Updating…" : "Use the new version"}
            </Button>
          </Alert>
        )}
        {!loading && catalog?.removed && (
          <p className="text-muted mt-3">
            This department curriculum is no longer shared. Your copy keeps working.
          </p>
        )}
        {updateError != null && <ErrorAlert error={updateError} className="mt-3" />}
      </div>
    </Card>
  );
}
