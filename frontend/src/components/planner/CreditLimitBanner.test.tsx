import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CreditLimitBanner from "./CreditLimitBanner";
import ScheduleSummary from "./ScheduleSummary";
import ScheduleCard from "./ScheduleCard";
import { conflicts, timetableConflict } from "@/test/fixtures/planner";

const NUMBERS = { courses: 6, credits: 27, hours: 18, conflictCourses: 0, overlappingMeetings: 0 };

describe("CreditLimitBanner", () => {
  it("warns when the plan is over the maximum", () => {
    render(<CreditLimitBanner limits={{ min: 12, max: 24, status: "over" }} credits={27} />);
    expect(screen.getByRole("status")).toHaveTextContent("More credits than this term allows");
    expect(screen.getByRole("status")).toHaveTextContent("27 credits planned; the maximum is 24.");
  });

  it("warns when the plan is under the minimum", () => {
    render(<CreditLimitBanner limits={{ min: 12, max: 24, status: "under" }} credits={7} />);
    expect(screen.getByRole("status")).toHaveTextContent("7 credits planned; the minimum is 12.");
  });

  it.each([
    ["inside the range", { min: 12, max: 24, status: "ok" as const }],
    ["no range", null],
  ])("stays hidden %s", (_, limits) => {
    const { container } = render(<CreditLimitBanner limits={limits} credits={18} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ScheduleSummary credit range", () => {
  it.each([
    [{ min: 12, max: 24, status: "over" as const }, "(12–24 allowed)"],
    [{ min: null, max: 24, status: "over" as const }, "(max 24)"],
    [{ min: 12, max: null, status: "ok" as const }, "(min 12)"],
  ])("shows %j as %s", (limits, text) => {
    render(<ScheduleSummary numbers={NUMBERS} limits={limits} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("shows nothing extra without a range", () => {
    render(<ScheduleSummary numbers={NUMBERS} />);
    expect(screen.queryByText(/allowed|max|min/)).not.toBeInTheDocument();
  });
});

describe("ScheduleCard", () => {
  it("shows the credit warning above the days", () => {
    render(
      <ScheduleCard
        timetable={{ ...timetableConflict, credit_limits: { min: 12, max: 18, status: "over" } }}
        conflicts={conflicts.conflicts}
      />,
    );
    expect(screen.getByText("More credits than this term allows")).toBeInTheDocument();
  });
});
