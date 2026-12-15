"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { homePath } from "@/lib/routes";
import Spinner from "@/components/Spinner";

/** Home: logged in → the user's start page, logged out → /login. */
export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? homePath(user.role) : "/login");
  }, [loading, user, router]);

  return (
    <div className="flex justify-center py-16">
      <Spinner />
    </div>
  );
}
