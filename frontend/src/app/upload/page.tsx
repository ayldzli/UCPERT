"use client";

import { useState } from "react";
import ActiveCurriculum from "@/components/ActiveCurriculum";
import Card from "@/components/Card";
import GraduationProgress from "@/components/GraduationProgress";
import RequireAuth from "@/components/RequireAuth";
import UploadForm from "@/components/UploadForm";

export default function UploadPage() {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <RequireAuth role="student">
      <Card>
        <h1 className="text-3xl">Upload your curriculum</h1>
        <p className="text-muted mt-1 mb-6">A little planning. A better week.</p>
        <UploadForm onUploaded={() => setRefreshKey((k) => k + 1)} />
      </Card>
      <ActiveCurriculum refreshKey={refreshKey} />
      <GraduationProgress refreshKey={refreshKey} />
    </RequireAuth>
  );
}
