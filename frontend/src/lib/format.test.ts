import { describe, expect, it } from "vitest";
import {
  courseCode,
  dayName,
  formatDays,
  formatMeetings,
  formatTimeRange,
  seatsLabel,
} from "./format";

describe("formatTimeRange", () => {
  it("writes AM once when both times are in the morning", () => {
    expect(formatTimeRange("10:30", "11:45")).toBe("10:30–11:45 AM");
  });

  it("writes PM once for afternoon ranges and converts 12:00", () => {
    expect(formatTimeRange("12:00", "13:15")).toBe("12:00–1:15 PM");
  });

  it("writes both periods when the range crosses noon", () => {
    expect(formatTimeRange("11:00", "13:00")).toBe("11:00 AM–1:00 PM");
  });

  it("drops the leading zero of the hour", () => {
    expect(formatTimeRange("09:00", "09:50")).toBe("9:00–9:50 AM");
  });
});

describe("formatDays", () => {
  it("abbreviates Tuesday and Thursday", () => {
    expect(formatDays([{ day: "TUE" }, { day: "THU" }])).toBe("Tu Th");
  });

  it("orders days within the week and removes duplicates", () => {
    expect(formatDays([{ day: "FRI" }, { day: "MON" }, { day: "WED" }, { day: "MON" }])).toBe(
      "M W F",
    );
  });

  it("returns an empty string without meetings", () => {
    expect(formatDays([])).toBe("");
  });
});

describe("dayName and courseCode", () => {
  it("expands a day code", () => {
    expect(dayName("TUE")).toBe("Tuesday");
  });

  it("puts a space between letters and digits", () => {
    expect(courseCode("PSY101")).toBe("PSY 101");
    expect(courseCode("CS201")).toBe("CS 201");
  });
});

describe("formatMeetings", () => {
  it("joins days with the shared time range", () => {
    const meetings = [
      { day: "TUE", start: "12:00", end: "13:15" },
      { day: "THU", start: "12:00", end: "13:15" },
    ] as const;
    expect(formatMeetings([...meetings])).toBe("Tu Th · 12:00–1:15 PM");
  });

  it("writes M W F for a three-day section", () => {
    const meetings = (["MON", "WED", "FRI"] as const).map((day) => ({
      day,
      start: "11:00",
      end: "11:50",
    }));
    expect(formatMeetings(meetings)).toBe("M W F · 11:00–11:50 AM");
  });

  it("separates different times with a semicolon, earliest day first", () => {
    const meetings = [
      { day: "FRI", start: "14:00", end: "16:50" },
      { day: "MON", start: "09:00", end: "09:50" },
      { day: "WED", start: "09:00", end: "09:50" },
    ] as const;
    expect(formatMeetings([...meetings])).toBe("M W · 9:00–9:50 AM; F · 2:00–4:50 PM");
  });

  it("returns an empty string without meetings", () => {
    expect(formatMeetings([])).toBe("");
  });
});

describe("seatsLabel", () => {
  it("formats open seats, one seat, full and unknown", () => {
    expect(seatsLabel(14)).toBe("14 seats open");
    expect(seatsLabel(1)).toBe("1 seat open");
    expect(seatsLabel(0)).toBe("Full");
    expect(seatsLabel(null)).toBe("");
  });
});
