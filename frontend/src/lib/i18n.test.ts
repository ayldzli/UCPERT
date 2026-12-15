import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import tr from "@/locales/tr";
import { LOCALE_KEY, LOCALE_SCRIPT, setLocale, t, translate } from "./i18n";
import { formatMeetings, seatsLabel } from "./format";
import { plural } from "./timetable";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) && !full.includes("locales")
      ? [full]
      : [];
  });
}

/** Every literal text passed to t()/tNow(), also both texts of `t(n === 1 ? "…" : "…")`. */
function usedKeys(): string[] {
  const keys = new Set<string>();
  const literal = String.raw`"((?:[^"\\]|\\.)*)"`;
  const direct = new RegExp(String.raw`\b(?:t|tNow)\(\s*` + literal, "g");
  const choice = new RegExp(
    String.raw`\b(?:t|tNow)\(\s*[\w.]+ === \d\s*\?\s*` + literal + String.raw`\s*:\s*` + literal,
    "g",
  );
  for (const file of sourceFiles(path.resolve(__dirname, ".."))) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(direct)) keys.add(JSON.parse(`"${m[1]}"`));
    for (const m of text.matchAll(choice)) {
      keys.add(JSON.parse(`"${m[1]}"`));
      keys.add(JSON.parse(`"${m[2]}"`));
    }
  }
  return [...keys];
}

// Texts built from variables: plural() keys, short day names, plan status, header tabs.
const DYNAMIC = [
  ...["course", "credit", "course conflict", "overlapping meeting"].flatMap((w) => [
    `{n} ${w}`,
    `{n} ${w}s`,
  ]),
  ...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  ...["Draft plan", "Has conflicts", "Shared", "Reviewed"],
  ...["Course planner", "Courses", "Curriculum"],
];

afterEach(() => setLocale("en"));

describe("Turkish dictionary", () => {
  it("has every text the code translates", () => {
    const keys = [...usedKeys(), ...DYNAMIC];
    expect(keys.length).toBeGreaterThan(150);
    expect(keys.filter((k) => !(k in tr))).toEqual([]);
  });

  it("keeps the placeholders of every text", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const broken = Object.entries(tr).filter(([en, tr]) => names(en).join() !== names(tr).join());
    expect(broken).toEqual([]);
  });
});

describe("i18n", () => {
  it("English is the default and the key itself", () => {
    expect(translate("en", "Log out")).toBe("Log out");
    expect(translate("en", "Showing {n} of {total}", { n: 3, total: 9 })).toBe("Showing 3 of 9");
    expect(t("Log out")).toBe("Log out");
  });

  it("Turkish looks the text up and falls back to English", () => {
    expect(translate("tr", "Log out")).toBe("Çıkış yap");
    expect(translate("tr", "Showing {n} of {total}", { n: 3, total: 9 })).toBe(
      "9 dersten 3 tanesi gösteriliyor",
    );
    expect(translate("tr", "Not translated yet")).toBe("Not translated yet");
  });

  it("switching saves the choice, sets <html lang> and changes the helpers", () => {
    setLocale("tr");
    expect(window.localStorage.getItem(LOCALE_KEY)).toBe("tr");
    expect(document.documentElement.lang).toBe("tr");
    expect(plural(2, "credit")).toBe("2 kredi");
    expect(seatsLabel(0)).toBe("Dolu");
    expect(formatMeetings([{ day: "TUE", start: "13:00", end: "14:15" }])).toBe(
      "Sal · 13:00–14:15",
    );
    setLocale("en");
    expect(window.localStorage.getItem(LOCALE_KEY)).toBeNull();
    expect(formatMeetings([{ day: "TUE", start: "13:00", end: "14:15" }])).toBe(
      "Tu · 1:00–2:15 PM",
    );
  });

  it("the head script sets lang before the first paint", () => {
    window.localStorage.setItem(LOCALE_KEY, "tr");
    document.documentElement.lang = "en";
    new Function(LOCALE_SCRIPT)();
    expect(document.documentElement.lang).toBe("tr");
  });
});
