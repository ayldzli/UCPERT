"use client";

import { useT } from "@/lib/i18n";

export default function Spinner({ label }: { label?: string }) {
  const t = useT();
  return (
    <span role="status" className="text-muted inline-flex items-center gap-2 text-sm">
      <span
        aria-hidden="true"
        className="border-border border-t-primary size-4 animate-spin rounded-full border-2"
      />
      <span>{label ?? t("Loading…")}</span>
    </span>
  );
}
