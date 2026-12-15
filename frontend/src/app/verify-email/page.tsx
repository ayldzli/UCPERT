"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import VerifyEmail from "@/components/account/VerifyEmail";
import Spinner from "@/components/Spinner";

function WithToken() {
  return <VerifyEmail token={useSearchParams().get("token") ?? ""} />;
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <WithToken />
    </Suspense>
  );
}
