import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ScheduleCard from "./ScheduleCard";
import {
  conflicts,
  timetableConflict,
  timetableEmpty,
  timetableTimeUnavailable,
} from "@/test/fixtures/planner";

describe("ScheduleCard", () => {
  it("marks a conflict day with the word 'Conflict' and the red style, not colour alone", () => {
    // Arrange / Act
    render(<ScheduleCard timetable={timetableConflict} conflicts={conflicts.conflicts} />);
    // Assert
    const tuesday = screen.getByRole("region", { name: "Tuesday, has a conflict" });
    expect(within(tuesday).getByText("Conflict")).toBeInTheDocument();
    expect(tuesday.className).toContain("bg-conflict-bg");
    const monday = screen.getByRole("region", { name: "Monday" });
    expect(within(monday).getByText("2 classes")).toBeInTheDocument();
  });

  it("gives conflicting classes the ⚠ icon and 'conflict' in their accessible name", () => {
    render(<ScheduleCard timetable={timetableConflict} conflicts={conflicts.conflicts} />);
    const tuesday = screen.getByRole("region", { name: "Tuesday, has a conflict" });
    const psy = within(tuesday).getByRole("group", {
      name: /^PSY 101 Introduction to Psychology .*, Tuesday, conflict$/,
    });
    expect(psy).toHaveAccessibleName(/conflict$/);
    expect(within(psy).getByTestId("conflict-icon")).toBeInTheDocument();
    const econ = within(tuesday).getByRole("group", { name: /ECON 101/ });
    expect(econ).not.toHaveAccessibleName(/conflict/);
  });

  it("shows the banner numbers and the weekly summary", () => {
    render(<ScheduleCard timetable={timetableConflict} conflicts={conflicts.conflicts} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "1 course conflict · 2 overlapping meetings",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("MATH 221 and PSY 101 overlap Tue & Thu");
    expect(screen.getByText("6 courses")).toBeInTheDocument();
    expect(screen.getByText("20 credits")).toBeInTheDocument();
  });

  it("switches between Week and List", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<ScheduleCard timetable={timetableConflict} conflicts={conflicts.conflicts} />);
    // Act
    await user.click(screen.getByRole("button", { name: "List" }));
    // Assert – one row per course, MATH221 once with Tu Th
    const list = screen.getByRole("list", { name: "Courses in this plan" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(6);
    expect(within(list).getByText(/Tu Th · 10:00–11:00 AM/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Monday/ })).not.toBeInTheDocument();
  });

  it("calls onSelectBlock with the section id when a class is tapped", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ScheduleCard timetable={timetableConflict} conflicts={[]} onSelectBlock={onSelect} />);
    await user.click(
      screen.getAllByRole("button", { name: /^MATH 221 Calculus II .*, Tuesday/ })[0],
    );
    expect(onSelect).toHaveBeenCalledWith(5);
  });

  it("shows the empty-plan message", () => {
    render(<ScheduleCard timetable={timetableEmpty} conflicts={[]} />);
    expect(screen.getByText("Add courses to build your week")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lists sections without published times in an amber note", () => {
    render(<ScheduleCard timetable={timetableTimeUnavailable} conflicts={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent(/HIST120/);
  });

  it("provides the responsive schedule columns and a removable List view row", async () => {
    const onRemoveBlock = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <ScheduleCard
        timetable={timetableConflict}
        conflicts={conflicts.conflicts}
        onRemoveBlock={onRemoveBlock}
      />,
    );

    // md=768 two columns, lg=1024 three columns, xl=1440 five columns.
    const grid = container.querySelector(".md\\:grid-cols-2");
    expect(grid).toHaveClass("lg:grid-cols-3", "xl:grid-cols-5");

    await user.click(screen.getByRole("button", { name: "List" }));
    await user.click(screen.getByRole("button", { name: "Remove MATH 221" }));
    expect(onRemoveBlock).toHaveBeenCalledTimes(1);
  });

  it("names each Remove button after its course and disables them while saving", async () => {
    const user = userEvent.setup();
    render(
      <ScheduleCard
        timetable={timetableConflict}
        conflicts={conflicts.conflicts}
        onRemoveBlock={vi.fn()}
        busy
      />,
    );
    await user.click(screen.getByRole("button", { name: "List" }));
    const buttons = screen.getAllByRole("button", { name: /^Remove / });
    expect(new Set(buttons.map((b) => b.getAttribute("aria-label"))).size).toBe(buttons.length);
    buttons.forEach((b) => expect(b).toBeDisabled());
  });
});
