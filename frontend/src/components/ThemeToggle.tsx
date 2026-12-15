"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  THEME_ORDER,
  applyThemeChoice,
  readThemeChoice,
  subscribeThemeChoice,
  watchSystemTheme,
  type ThemeChoice,
} from "@/lib/theme";

const LABEL: Record<ThemeChoice, string> = { system: "System", light: "Light", dark: "Dark" };
const ICON = { system: Monitor, light: Sun, dark: Moon } as const;

/** One button that cycles System → Light → Dark. Its name says the current theme and the next one. */
export default function ThemeToggle() {
  // null on the server (it cannot know the stored choice), so the first render shows no icon.
  const choice = useSyncExternalStore<ThemeChoice | null>(
    subscribeThemeChoice,
    readThemeChoice,
    () => null,
  );

  useEffect(() => {
    if (choice !== "system") return;
    return watchSystemTheme(() => applyThemeChoice("system"));
  }, [choice]);

  const current = choice ?? "system";
  const next = THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length];
  const Icon = ICON[current];

  return (
    <button
      type="button"
      aria-label={`Theme: ${LABEL[current]}. Switch to ${LABEL[next]}`}
      title={`Theme: ${LABEL[current]}`}
      onClick={() => applyThemeChoice(next)}
      className="text-muted hover:bg-page hover:text-ink flex size-11 items-center justify-center rounded-xl"
    >
      {choice && <Icon aria-hidden="true" className="size-5" />}
    </button>
  );
}
