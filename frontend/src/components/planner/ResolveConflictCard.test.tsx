import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ResolveConflictCard from "./ResolveConflictCard";
import {
  alternatives,
  alternativesNone,
  conflicts,
  timetableConflict,
} from "@/test/fixtures/planner";

describe("ResolveConflictCard", () => {
  it("explains the overlap and lists both courses", () => {
    render(
      <ResolveConflictCard
        conflicts={conflicts.conflicts}
        alternatives={alternatives.alternatives}
        timetable={timetableConflict}
        onSwitch={vi.fn()}
      />,
    );
    expect(
      screen.getByText("These courses overlap for 30 minutes on Tuesday and Thursday."),
    ).toBeInTheDocument();
    expect(screen.getByText("MATH 221 · Calculus II")).toBeInTheDocument();
    expect(screen.getByText("PSY 101 · Introduction to Psychology")).toBeInTheDocument();
    expect(screen.getByText("PSY 101–02 · M W F · 12:00–12:50 PM")).toBeInTheDocument();
    expect(screen.getByText("No conflicts · 14 seats open")).toBeInTheDocument();
  });

  it("'Switch section' passes the alternative's section id", async () => {
    // Arrange
    const user = userEvent.setup();
    const onSwitch = vi.fn();
    render(
      <ResolveConflictCard
        conflicts={conflicts.conflicts}
        alternatives={alternatives.alternatives}
        onSwitch={onSwitch}
      />,
    );
    // Act
    await user.click(screen.getByRole("button", { name: "Switch section to PSY 101 section 02" }));
    // Assert
    expect(onSwitch).toHaveBeenCalledWith(7);
  });

  it("offers 'Add anyway' and 'Cancel' for a blocked add", async () => {
    const user = userEvent.setup();
    const onAddAnyway = vi.fn();
    const onCancel = vi.fn();
    render(
      <ResolveConflictCard
        conflicts={conflicts.conflicts}
        alternatives={alternatives.alternatives}
        onSwitch={vi.fn()}
        onAddAnyway={onAddAnyway}
        onCancel={onCancel}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Add anyway" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onAddAnyway).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("shows the server's message when no other section fits", () => {
    render(
      <ResolveConflictCard
        conflicts={conflicts.conflicts}
        alternatives={[]}
        noAlternativesMessage={alternativesNone.message}
        onSwitch={vi.fn()}
      />,
    );
    expect(
      screen.getByText("No other section of MATH221 fits your current plan."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Switch section to/ })).not.toBeInTheDocument();
  });
});
