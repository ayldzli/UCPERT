import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import CourseCard from "@/components/CourseCard";
import { cs201, hist120, psy101 } from "@/test/fixtures/courses";

describe("CourseCard", () => {
  it("shows code, credits, title, elective badge and both sections of PSY101", () => {
    // Arrange / Act
    render(<CourseCard course={psy101} />);
    // Assert
    expect(screen.getByText("PSY 101")).toBeInTheDocument();
    expect(screen.getByText("3 credits")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Introduction to Psychology" })).toBeInTheDocument();
    expect(screen.getByText("Elective · social")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Tu Th · 10:30–11:45 AM")).toBeInTheDocument();
    expect(screen.getByText("M W F · 12:00–12:50 PM")).toBeInTheDocument();
    expect(screen.getByText("14 seats open")).toBeInTheDocument();
  });

  it("says 'Time not published' for a section without times", () => {
    render(<CourseCard course={hist120} />);
    expect(screen.getByText("Time not published")).toBeInTheDocument();
    expect(screen.queryByText(/·\s*\d+:\d+/)).not.toBeInTheDocument();
  });

  it("says 'Full' at 0 seats and shows nothing when the seat count is unknown", () => {
    render(<CourseCard course={cs201} />);
    expect(screen.getByText("Full")).toBeInTheDocument();
    render(<CourseCard course={hist120} />);
    // HIST120's only section has unknown seats: no seat text at all
    const histCard = screen.getByRole("heading", { name: "World History" }).closest("article")!;
    expect(within(histCard).queryByText(/seat|Full/)).not.toBeInTheDocument();
  });

  it("shows prerequisites as 'Requires CS 101'", () => {
    render(<CourseCard course={cs201} />);
    expect(screen.getByText("Requires CS 101")).toBeInTheDocument();
    expect(screen.getByText("Section 01 · Dr. Kaya")).toBeInTheDocument();
  });

  it("lets the planner add an action to every section", () => {
    const action = vi.fn((section) => <button>Add {section.section}</button>);
    render(<CourseCard course={psy101} renderSectionAction={action} />);
    expect(screen.getByRole("button", { name: "Add 01" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 02" })).toBeInTheDocument();
    expect(action).toHaveBeenCalledWith(psy101.sections[0], psy101);
  });
});
