/** Text formatting that matches docs/design_idea.pdf ("10:30–11:45 AM", "Tu Th", "PSY 101"). */
import type { Day } from "./types";
import { currentLocale } from "./i18n";

const DAY_ORDER: Day[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const DAY_ABBREVIATION: Record<Day, string> = {
  MON: "M",
  TUE: "Tu",
  WED: "W",
  THU: "Th",
  FRI: "F",
  SAT: "Sa",
  SUN: "Su",
};
// Turkish (beyond the design): standard short forms and 24-hour times.
const DAY_ABBREVIATION_TR: Record<Day, string> = {
  MON: "Pzt",
  TUE: "Sal",
  WED: "Çar",
  THU: "Per",
  FRI: "Cum",
  SAT: "Cmt",
  SUN: "Paz",
};
const DAY_NAME_TR: Record<Day, string> = {
  MON: "Pazartesi",
  TUE: "Salı",
  WED: "Çarşamba",
  THU: "Perşembe",
  FRI: "Cuma",
  SAT: "Cumartesi",
  SUN: "Pazar",
};
const DAY_NAME: Record<Day, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

function split(time: string): { hour12: number; minutes: string; period: "AM" | "PM" } {
  const [h, m] = time.split(":");
  const hour = Number(h);
  return {
    hour12: hour % 12 === 0 ? 12 : hour % 12,
    minutes: m,
    period: hour >= 12 ? "PM" : "AM",
  };
}

/** `("10:30","11:45")` → `"10:30–11:45 AM"`; the AM/PM is written once when both match. */
export function formatTimeRange(start: string, end: string): string {
  if (currentLocale() === "tr") return `${start}–${end}`;
  const a = split(start);
  const b = split(end);
  const from = `${a.hour12}:${a.minutes}`;
  const to = `${b.hour12}:${b.minutes}`;
  if (a.period === b.period) return `${from}–${to} ${b.period}`;
  return `${from} ${a.period}–${to} ${b.period}`;
}

/** Day abbreviations in week order, e.g. `"Tu Th"`, `"M W F"`. */
export function formatDays(meetings: { day: Day }[]): string {
  const days = new Set(meetings.map((m) => m.day));
  return DAY_ORDER.filter((d) => days.has(d))
    .map((d) => (currentLocale() === "tr" ? DAY_ABBREVIATION_TR : DAY_ABBREVIATION)[d])
    .join(" ");
}

export function dayName(day: Day): string {
  return (currentLocale() === "tr" ? DAY_NAME_TR : DAY_NAME)[day];
}

/** `"PSY101"` → `"PSY 101"`. Codes that do not look like letters+digits are returned unchanged. */
export function courseCode(code: string): string {
  const match = /^([A-Za-z]+)\s*(\d.*)$/.exec(code.trim());
  return match ? `${match[1].toUpperCase()} ${match[2]}` : code;
}

/**
 * Meeting times as the design shows them: `"Tu Th · 12:00–1:15 PM"`. Meetings with the same
 * start/end share one group; different times are separated by "; ", e.g. `"M W · 9:00–9:50 AM; F · 2:00–4:50 PM"`.
 */
export function formatMeetings(meetings: { day: Day; start: string; end: string }[]): string {
  const groups = new Map<string, { day: Day; start: string; end: string }[]>();
  for (const m of meetings) {
    const key = `${m.start}-${m.end}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.values()]
    .sort((a, b) => DAY_ORDER.indexOf(a[0].day) - DAY_ORDER.indexOf(b[0].day))
    .map((group) => `${formatDays(group)} · ${formatTimeRange(group[0].start, group[0].end)}`)
    .join("; ");
}

/** `14` → `"14 seats open"`, `1` → `"1 seat open"`, `0` → `"Full"`, unknown (`null`) → `""`. */
export function seatsLabel(seats: number | null): string {
  if (seats === null) return "";
  if (currentLocale() === "tr") return seats === 0 ? "Dolu" : `${seats} boş yer`;
  if (seats === 0) return "Full";
  return `${seats} ${seats === 1 ? "seat" : "seats"} open`;
}
