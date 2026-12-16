import { Suspense } from "react";
import CourseCatalogue from "@/components/CourseCatalogue";
import RequireAuth from "@/components/RequireAuth";
import Spinner from "@/components/Spinner";

export default function CoursesPage() {
  return (
    <RequireAuth role="student">
      {/* useSearchParams (the ?q= in the URL) needs a Suspense boundary */}
      <Suspense fallback={<Spinner />}>
        <CourseCatalogue />
      </Suspense>
    </RequireAuth>
  );
}
