import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TimetableGenerator, { gapLabel } from "./TimetableGenerator";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import { courses } from "@/test/fixtures/planner";
import type { GenerateResponse } from "@/lib/types";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  searchCourses: vi.fn(),
  generateTimetables: vi.fn(),
  replaceSections: vi.fn(),
}));

const twoOptions: GenerateResponse = {
  results: [
    {
      section_ids: [11, 22],
      sections: [
        {
          section_id: 11,
          course: "MATH221",
          title: "Calculus II",
          section: "01",
          seats: 50,
          meetings: [{ day: "TUE", start: "10:00", end: "11:00" }],
        },
        {
          section_id: 22,
          course: "PSY101",
          title: "Introduction to Psychology",
          section: "02",
          seats: 14,
          meetings: [{ day: "MON", start: "12:00", end: "12:50" }],
        },
      ],
      days_on_campus: 2,
      gap_minutes: 0,
      violations: [],
    },
    {
      section_ids: [11, 23],
      sections: [],
      days_on_campus: 3,
      gap_minutes: 90,
      violations: ["PSY101: class on Fri, which you wanted free"],
    },
  ],
  problems: [],
  explored: 12,
  truncated: false,
};

beforeEach(() => {
  vi.mocked(api.searchCourses).mockReset().mockResolvedValue(courses);
  vi.mocked(api.generateTimetables).mockReset().mockResolvedValue(twoOptions);
  vi.mocked(api.replaceSections).mockReset();
});

function renderGenerator(initialCourses = ["MATH221", "PSY101"]) {
  const onApplied = vi.fn();
  render(<TimetableGenerator planId={7} initialCourses={initialCourses} onApplied={onApplied} />);
  return onApplied;
}

describe("TimetableGenerator", () => {
  it("sends the courses and preferences and lists the options", async () => {
    const user = userEvent.setup();
    renderGenerator();
    await user.selectOptions(screen.getByLabelText("Start no earlier than"), "10:00");
    await user.click(screen.getByRole("button", { name: "Fri" }));
    expect(screen.getByRole("button", { name: "Fri" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByLabelText("Include full sections"));
    await user.click(screen.getByRole("button", { name: "Find timetables" }));

    expect(api.generateTimetables).toHaveBeenCalledWith(7, {
      courses: ["MATH221", "PSY101"],
      earliest_start: "10:00",
      latest_end: undefined,
      free_days: ["FRI"],
      include_full: true,
    });
    expect(await screen.findByRole("heading", { name: "2 timetables found" })).toBeInTheDocument();
    const first = screen.getByRole("article", { name: "Option 1" });
    expect(within(first).getByText("2 days on campus · no gaps")).toBeInTheDocument();
    expect(within(first).getByText("Meets all your preferences")).toBeInTheDocument();
    const second = screen.getByRole("article", { name: "Option 2" });
    expect(
      within(second).getByText("PSY101: class on Fri, which you wanted free"),
    ).toBeInTheDocument();
    expect(within(second).getByText("3 days on campus · 1 h 30 min gaps")).toBeInTheDocument();
  });

  it("uses an option and tells the planner", async () => {
    const user = userEvent.setup();
    vi.mocked(api.replaceSections).mockResolvedValue({} as never);
    const onApplied = renderGenerator();
    await user.click(screen.getByRole("button", { name: "Find timetables" }));
    await user.click(await screen.findByRole("button", { name: "Use option 1" }));
    expect(api.replaceSections).toHaveBeenCalledWith(7, [11, 22]);
    expect(onApplied).toHaveBeenCalled();
  });

  it("adds and removes courses", async () => {
    const user = userEvent.setup();
    renderGenerator([]);
    expect(screen.getByText("No courses yet. Add at least one.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find timetables" })).toBeDisabled();
    const pick = screen.getByLabelText("Add a course");
    await screen.findByRole("option", { name: /PSY 101/ });
    await user.selectOptions(pick, "PSY101");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(
      within(screen.getByRole("list", { name: "Chosen courses" })).getByText("PSY 101"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /PSY 101/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove PSY 101" }));
    expect(screen.getByText("No courses yet. Add at least one.")).toBeInTheDocument();
  });

  it("explains when nothing fits", async () => {
    const user = userEvent.setup();
    vi.mocked(api.generateTimetables).mockResolvedValue({
      results: [],
      problems: ["MATH221 and PSY101 overlap in every section."],
      explored: 3,
      truncated: false,
    });
    renderGenerator();
    await user.click(screen.getByRole("button", { name: "Find timetables" }));
    expect(await screen.findByRole("heading", { name: "No timetable found" })).toBeInTheDocument();
    expect(screen.getByText("MATH221 and PSY101 overlap in every section.")).toBeInTheDocument();
  });

  it("clears old results when an input changes and shows errors", async () => {
    const user = userEvent.setup();
    renderGenerator();
    await user.click(screen.getByRole("button", { name: "Find timetables" }));
    await screen.findByRole("heading", { name: "2 timetables found" });
    await user.selectOptions(screen.getByLabelText("Finish by"), "16:00");
    expect(screen.queryByRole("heading", { name: "2 timetables found" })).not.toBeInTheDocument();

    vi.mocked(api.generateTimetables).mockImplementation(() =>
      Promise.reject(new ApiError(400, { error: "Some courses cannot be planned." })),
    );
    await user.click(screen.getByRole("button", { name: "Find timetables" }));
    expect(await screen.findByText(/Some courses cannot be planned/)).toBeInTheDocument();
  });
});

describe("gapLabel", () => {
  it.each([
    [0, "no"],
    [45, "45 min"],
    [60, "1 h"],
    [150, "2 h 30 min"],
  ])("%i → %s", (minutes, label) => expect(gapLabel(minutes)).toBe(label));
});
