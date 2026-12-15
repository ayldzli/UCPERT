"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/lib/i18n";

/**
 * Re-mounts the app when the language changes, so every text – also those from plain helpers like
 * formatMeetings() – is drawn again in the new language. A language switch is rare; reloading data is fine.
 */
export default function LocaleRoot({ children }: { children: ReactNode }) {
  const locale = useLocale();
  return (
    <div key={locale} className="contents">
      {children}
    </div>
  );
}
