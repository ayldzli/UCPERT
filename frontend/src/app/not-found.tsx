"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import Card from "@/components/Card";
import { useT } from "@/lib/i18n";

/** Shown for any address that has no page (instead of Next.js's plain black-and-white 404). */
export default function NotFound() {
  const t = useT();
  return (
    <Card className="flex flex-col items-center gap-4 py-12 text-center">
      <span className="bg-primary-soft text-primary flex size-12 items-center justify-center rounded-full">
        <SearchX aria-hidden="true" className="size-6" />
      </span>
      <h1 className="text-2xl">{t("Page not found")}</h1>
      <p className="text-muted max-w-sm">
        {t(
          "This page does not exist or is not ready yet. Check the address, or go back to the start.",
        )}
      </p>
      <Link
        href="/"
        className="bg-primary inline-flex min-h-11 items-center rounded-xl px-5 font-medium text-white"
      >
        {t("Go to the start page")}
      </Link>
    </Card>
  );
}
