"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { homePath } from "@/lib/routes";
import Spinner from "@/components/Spinner";
import { useT } from "@/lib/i18n";

/** How long the spinner shows before the page offers links instead. */
export const SLOW_REDIRECT_MS = 6000;

/** Home: logged in → the user's start page, logged out → /login. */
export default function Home() {
  const t = useT();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [slow, setSlow] = useState(false);

  const target = loading ? null : user ? homePath(user.role) : "/login";

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  // The first visit to a page in `npm run dev` compiles it, which can take a
  // while on a laptop. Never leave the user with only a spinner.
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_REDIRECT_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <Spinner />
      {slow && (
        <p className="text-muted text-sm">
          {target ? (
            <>
              {t("This is taking longer than usual.")}{" "}
              <Link href={target} className="text-primary underline">
                {t("Continue")}
              </Link>
            </>
          ) : (
            <>
              {t("Still checking your session. Is the backend running?")}{" "}
              <Link href="/login" className="text-primary underline">
                {t("Go to log in")}
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
