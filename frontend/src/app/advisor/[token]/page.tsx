"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import RequireAuth from "@/components/RequireAuth";
import Spinner from "@/components/Spinner";
import AdvisorReview from "@/components/advisor/AdvisorReview";

function WithToken() {
  const { token } = useParams<{ token: string }>();
  return <AdvisorReview token={decodeURIComponent(token)} />;
}

export default function AdvisorReviewPage() {
  // Next 16: reading the URL (useParams, and usePathname in RequireAuth) must happen inside <Suspense>,
  // so this dynamic page can be prerendered.
  return (
    <Suspense fallback={<Spinner />}>
      <RequireAuth role="advisor">
        <WithToken />
      </RequireAuth>
    </Suspense>
  );
}
