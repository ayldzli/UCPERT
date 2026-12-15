"use client";

import { useEffect, useState } from "react";
import { ApiError, activeCurriculum } from "@/lib/api";
import type { ActiveCurriculum as ActiveCurriculumData } from "@/lib/types";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import { useT } from "@/lib/i18n";

interface Loaded {
  key: number;
  data?: ActiveCurriculumData;
  error?: unknown;
}

/** The curriculum the student is currently planning with (GET /curriculum/active). */
export default function ActiveCurriculum({ refreshKey }: { refreshKey: number }) {
  const t = useT();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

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

  return (
    <Card>
      <h2 className="text-xl">{t("Active curriculum")}</h2>
      <div className="mt-3 text-sm">
        {loading && <Spinner />}
        {!loading && notUploaded && (
          <p className="text-muted">{t("No curriculum uploaded yet.")}</p>
        )}
        {!loading && loaded?.error != null && !notUploaded && <ErrorAlert error={loaded.error} />}
        {!loading && loaded?.data && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-muted">{t("File")}</dt>
            <dd className="min-w-0 break-all">{loaded.data.filename}</dd>
            <dt className="text-muted">{t("Programme")}</dt>
            <dd>{loaded.data.program}</dd>
            <dt className="text-muted">{t("Courses")}</dt>
            <dd>{loaded.data.course_count}</dd>
            <dt className="text-muted">{t("Format")}</dt>
            <dd>{loaded.data.format}</dd>
          </dl>
        )}
      </div>
    </Card>
  );
}
