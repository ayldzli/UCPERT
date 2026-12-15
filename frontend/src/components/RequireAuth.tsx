"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import Spinner from "@/components/Spinner";
import { useT } from "@/lib/i18n";

interface RequireAuthProps {
  children: ReactNode;
  /** Only this role may see the page; others get "Not available for your account". */
  role?: "student" | "advisor" | "admin";
}

export default function RequireAuth({ children, role }: RequireAuthProps) {
  const t = useT();
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (role && user.role !== role) {
    return (
      <p role="alert" className="text-muted py-16 text-center">
        {t("Not available for your account.")}
      </p>
    );
  }

  return <>{children}</>;
}
