import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DayCard from "./DayCard";
import { timetableConflict } from "@/test/fixtures/planner";
import { blocksOf } from "@/lib/timetable";

describe("DayCard", () => {
  it("shows normal class counts and opens a block", async () => {
    const onSelectBlock = vi.fn();
    const user = userEvent.setup();
    render(
      <DayCard
        day="MON"
        blocks={blocksOf(timetableConflict, "MON")}
        allCodes={["MATH221", "PSY101"]}
        onSelectBlock={onSelectBlock}
      />,
    );

    const monday = screen.getByRole("region", { name: "Monday" });
    expect(within(monday).getByText("2 classes")).toBeInTheDocument();
    await user.click(within(monday).getAllByRole("button")[0]);
    expect(onSelectBlock).toHaveBeenCalled();
  });

  it("marks a conflicting day and shows Conflict text", () => {
    render(
      <DayCard
        day="TUE"
        blocks={blocksOf(timetableConflict, "TUE")}
        allCodes={["MATH221", "PSY101"]}
      />,
    );

    const tuesday = screen.getByRole("region", { name: "Tuesday, has a conflict" });
    expect(within(tuesday).getByText("Conflict")).toBeInTheDocument();
  });

  it("marks affected blocks when a prerequisite is missing", () => {
    render(
      <DayCard
        day="MON"
        blocks={blocksOf(timetableConflict, "MON")}
        allCodes={["MATH221", "PSY101"]}
        missingPrerequisiteCodes={new Set(["CS201"])}
      />,
    );

    expect(screen.getAllByText("Prerequisite missing").length).toBeGreaterThan(0);
  });
});
