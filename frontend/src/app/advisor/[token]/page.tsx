"use client";

import { useParams } from "next/navigation";
import RequireAuth from "@/components/RequireAuth";
import AdvisorReview from "@/components/advisor/AdvisorReview";

export default function AdvisorReviewPage() {
  const { token } = useParams<{ token: string }>();
  return (
    <RequireAuth role="advisor">
      <AdvisorReview token={decodeURIComponent(token)} />
    </RequireAuth>
  );
}
