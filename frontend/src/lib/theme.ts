/**
 * Colour theme (beyond the design): "system" follows the device, "light"/"dark" force one.
 * The choice is kept in localStorage (per browser); <html data-theme> always holds the theme in use,
 * "light" or "dark", which is what globals.css reads.
 */

export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "ucpert_theme";
export const THEME_ORDER: ThemeChoice[] = ["system", "light", "dark"];

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readThemeChoice(): ThemeChoice {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system"; // storage can be blocked (private mode, sandboxed frames)
  }
}

export function resolveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "system") return choice;
  return typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches
    ? "dark"
    : "light";
}

export function applyThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // still applied for this page view
  }
  document.documentElement.dataset.theme = resolveTheme(choice);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const CHANGE_EVENT = "ucpert-theme-change";

/** For useSyncExternalStore: re-reads the choice after a change here or in another tab. */
export function subscribeThemeChoice(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Calls `onChange` when the device switches light/dark while the choice is "system". Returns the cleanup. */
export function watchSystemTheme(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Runs in <head> before the first paint, so a dark page never flashes white. Kept tiny and self-contained:
 * it cannot import this module.
 */
export const THEME_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}");}catch(e){}var d=c==="dark"||(c!=="light"&&window.matchMedia&&window.matchMedia("${DARK_QUERY}").matches);document.documentElement.dataset.theme=d?"dark":"light";})();`;
