"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ResetPasswordForm from "@/components/account/ResetPasswordForm";
import Spinner from "@/components/Spinner";

function WithToken() {
  return <ResetPasswordForm token={useSearchParams().get("token") ?? ""} />;
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <WithToken />
    </Suspense>
  );
}
