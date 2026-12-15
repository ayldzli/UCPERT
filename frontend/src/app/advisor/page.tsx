"use client";

import RequireAuth from "@/components/RequireAuth";
import AdvisorInbox from "@/components/advisor/AdvisorInbox";

export default function AdvisorPage() {
  return (
    <RequireAuth role="advisor">
      <AdvisorInbox />
    </RequireAuth>
  );
}
