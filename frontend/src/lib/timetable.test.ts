import { describe, expect, it } from "vitest";
import {
  blocksOf,
  courseColor,
  dayHasConflict,
  overlapFacts,
  planCourseCodes,
  plural,
  sectionToResolve,
  summary,
  toMinutes,
  uniqueCourses,
  visibleDays,
  weeklyHours,
} from "./timetable";
import { conflicts, timetableClean, timetableConflict } from "@/test/fixtures/planner";
import type { Timetable } from "./types";

describe("toMinutes", () => {
  it("converts HH:MM to minutes after midnight", () => {
    expect(toMinutes("10:30")).toBe(630);
    expect(toMinutes("00:00")).toBe(0);
    expect(toMinutes("23:59")).toBe(1439);
  });
});

describe("visibleDays", () => {
  it("shows Monday–Friday and hides an empty weekend", () => {
    expect(visibleDays(timetableConflict)).toEqual(["MON", "TUE", "WED", "THU", "FRI"]);
  });

  it("shows Saturday when it has a class", () => {
    const withSaturday: Timetable = {
      ...timetableClean,
      days: { ...timetableClean.days, SAT: [{ ...timetableConflict.days.MON![0] }] },
    };
    expect(visibleDays(withSaturday)).toEqual(["MON", "TUE", "WED", "THU", "FRI", "SAT"]);
  });
});

describe("dayHasConflict", () => {
  it("is true for Tuesday and false for Monday in the conflict plan", () => {
    expect(dayHasConflict(blocksOf(timetableConflict, "TUE"))).toBe(true);
    expect(dayHasConflict(blocksOf(timetableConflict, "MON"))).toBe(false);
  });
});

describe("courseColor", () => {
  it("keeps a course's colour when another course is added later in the alphabet", () => {
    const before = planCourseCodes(timetableConflict);
    const after = [...before, "ZZZ999"];
    for (const code of before) expect(courseColor(code, after)).toBe(courseColor(code, before));
  });

  it("cycles blue, purple, green, amber and never returns red", () => {
    const codes = ["A1", "B1", "C1", "D1", "E1"];
    expect(codes.map((c) => courseColor(c, codes))).toEqual([
      "blue",
      "purple",
      "green",
      "amber",
      "blue",
    ]);
  });
});

describe("weeklyHours", () => {
  it("adds up all class time in the conflict plan", () => {
    // CS201 3×50, ENG210 2×75, MATH221 2×60, PSY101 2×75, ECON101 2×75, CS318 1×170 → 890 min ≈ 14.8 h
    expect(weeklyHours(timetableConflict)).toBe(14.8);
  });
});

describe("summary", () => {
  it("gives the numbers for '1 course conflict · 2 overlapping meetings'", () => {
    const s = summary(timetableConflict, conflicts.conflicts);
    expect(s).toMatchObject({
      courses: 6,
      credits: 20,
      conflictCourses: 1,
      overlappingMeetings: 2,
    });
    expect(
      `${plural(s.conflictCourses, "course conflict")} · ${plural(s.overlappingMeetings, "overlapping meeting")}`,
    ).toBe("1 course conflict · 2 overlapping meetings");
  });

  it("has no conflicts for a clean plan", () => {
    expect(summary(timetableClean, []).conflictCourses).toBe(0);
  });
});

describe("uniqueCourses", () => {
  it("lists MATH221 once with its two meetings and marks it as conflicting", () => {
    const math = uniqueCourses(timetableConflict).filter((c) => c.course === "MATH221");
    expect(math).toHaveLength(1);
    expect(math[0].meetings.map((m) => m.day)).toEqual(["TUE", "THU"]);
    expect(math[0].conflict).toBe(true);
  });

  it("has one entry per planned section", () => {
    expect(uniqueCourses(timetableConflict)).toHaveLength(timetableConflict.course_count);
  });
});

describe("overlapFacts / sectionToResolve", () => {
  it("finds a 30-minute overlap on Tuesday and Thursday", () => {
    expect(overlapFacts(conflicts.conflicts)).toEqual({ minutes: 30, days: ["TUE", "THU"] });
  });

  it("offers alternatives for the section added last (PSY101-01)", () => {
    expect(sectionToResolve(conflicts.conflicts)).toBe(6);
    expect(sectionToResolve([])).toBeNull();
  });
});
