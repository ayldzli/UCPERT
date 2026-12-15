"use client";

import { useState } from "react";
import ActiveCurriculum from "@/components/ActiveCurriculum";
import Card from "@/components/Card";
import CompletedCoursesEditor from "@/components/CompletedCoursesEditor";
import DepartmentPicker from "@/components/DepartmentPicker";
import RequireAuth from "@/components/RequireAuth";
import UploadForm from "@/components/UploadForm";

/**
 * The Curriculum tab: choose a shared department curriculum or upload a file, see the active one, and keep the
 * list of completed courses up to date. Any change reloads the active curriculum and the completed courses
 * (their titles come from the active curriculum).
 */
export default function UploadPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <RequireAuth role="student">
      <h1 className="sr-only">Your curriculum</h1>
      <DepartmentPicker onSelected={refresh} />
      <Card>
        <h2 className="text-xl">Upload your curriculum</h2>
        <p className="text-muted mt-1 mb-6 text-sm">
          Or upload your department’s file (JSON, PDF or Excel). A little planning. A better week.
        </p>
        <UploadForm onUploaded={refresh} />
      </Card>
      <ActiveCurriculum refreshKey={refreshKey} onChanged={refresh} />
      <CompletedCoursesEditor refreshKey={refreshKey} />
    </RequireAuth>
  );
}
