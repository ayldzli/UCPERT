"use client";

import { useState } from "react";
import ActiveCurriculum from "@/components/ActiveCurriculum";
import Card from "@/components/Card";
import RequireAuth from "@/components/RequireAuth";
import UploadForm from "@/components/UploadForm";
import { useT } from "@/lib/i18n";

export default function UploadPage() {
  const t = useT();
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <RequireAuth role="student">
      <Card>
        <h1 className="text-3xl">{t("Upload your curriculum")}</h1>
        <p className="text-muted mt-1 mb-6">{t("A little planning. A better week.")}</p>
        <UploadForm onUploaded={() => setRefreshKey((k) => k + 1)} />
      </Card>
      <ActiveCurriculum refreshKey={refreshKey} />
    </RequireAuth>
  );
}
