"use client";

import { setLocale, useLocale } from "@/lib/i18n";

/** "TR" / "EN": switches the interface language. The name says where it goes, in that language. */
export default function LanguageSwitch() {
  const locale = useLocale();
  const next = locale === "en" ? "tr" : "en";
  return (
    <button
      type="button"
      lang={next}
      aria-label={next === "tr" ? "TR – Türkçe" : "EN – English"}
      title={next === "tr" ? "Türkçe" : "English"}
      onClick={() => setLocale(next)}
      className="text-muted hover:bg-page hover:text-ink flex size-11 items-center justify-center rounded-xl text-sm font-semibold"
    >
      {next.toUpperCase()}
    </button>
  );
}
