/**
 * Interface language (beyond the SRS): English (default) or Turkish.
 *
 * The English text is the key: `t("Log out")` returns it unchanged in English and looks it up in
 * src/locales/tr.ts in Turkish (falling back to English if a key is missing – a unit test checks none are).
 * `{name}` placeholders are filled from `vars`. Server messages (errors, conflict texts) stay English.
 */
import { useSyncExternalStore } from "react";
import tr from "@/locales/tr";

export type Locale = "en" | "tr";
import { LOCALE_KEY } from "./locale-script";

export { LOCALE_KEY, LOCALE_SCRIPT } from "./locale-script";
const CHANGE_EVENT = "ucpert-locale-change";

export type Vars = Record<string, string | number>;

export function readLocale(): Locale {
  try {
    return window.localStorage.getItem(LOCALE_KEY) === "tr" ? "tr" : "en";
  } catch {
    return "en";
  }
}

export function setLocale(locale: Locale): void {
  try {
    if (locale === "en") window.localStorage.removeItem(LOCALE_KEY);
    else window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // still applied for this page view
  }
  document.documentElement.lang = locale;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function translate(locale: Locale, text: string, vars?: Vars): string {
  const template = locale === "tr" ? (tr[text] ?? text) : text;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

/** The current language outside React (format helpers). English on the server. */
export function currentLocale(): Locale {
  return typeof window === "undefined" ? "en" : readLocale();
}

/** `t()` outside React, for helpers called while rendering. */
export function t(text: string, vars?: Vars): string {
  return translate(currentLocale(), text, vars);
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, readLocale, () => "en");
}

/** `const t = useT(); t("Log out")` – re-renders when the language changes. */
export function useT(): (text: string, vars?: Vars) => string {
  const locale = useLocale();
  return (text, vars) => translate(locale, text, vars);
}
