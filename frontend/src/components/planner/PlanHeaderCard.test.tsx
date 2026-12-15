import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlanHeaderCard from "./PlanHeaderCard";
import type { PlanSummary } from "@/lib/types";

const plans: PlanSummary[] = [
  {
    id: 1,
    semester: "Fall 2026",
    status: "has_conflicts",
    course_count: 6,
    advisor_comment: null,
    outdated: false,
  },
];

function renderCard(onDownloadCalendar?: () => void, onSubscribe?: () => void) {
  render(
    <PlanHeaderCard
      plans={plans}
      planId={1}
      status="has_conflicts"
      saving={false}
      advisorComment={null}
      onSelectPlan={vi.fn()}
      onDownloadCalendar={onDownloadCalendar}
      onSubscribe={onSubscribe}
    />,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("PlanHeaderCard Export menu", () => {
  it("prints the plan", async () => {
    // Arrange
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();
    renderCard(vi.fn());
    // Act
    await user.click(screen.getByRole("button", { name: "Export plan" }));
    await user.click(screen.getByRole("menuitem", { name: "Print or save as PDF" }));
    // Assert
    expect(print).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("downloads the calendar file", async () => {
    // Arrange
    const download = vi.fn();
    const user = userEvent.setup();
    renderCard(download);
    // Act
    await user.click(screen.getByRole("button", { name: "Export plan" }));
    await user.click(screen.getByRole("menuitem", { name: "Add to calendar (.ics)" }));
    // Assert
    expect(download).toHaveBeenCalledOnce();
  });

  it("closes with Escape and has no calendar item without a handler", async () => {
    // Arrange
    const user = userEvent.setup();
    renderCard();
    // Act
    await user.click(screen.getByRole("button", { name: "Export plan" }));
    // Assert
    expect(screen.getByRole("button", { name: "Export plan" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.queryByRole("menuitem", { name: /calendar/ })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("links to Find courses for phones", () => {
    renderCard();
    expect(screen.getByRole("link", { name: "Find courses" })).toHaveAttribute(
      "href",
      "#find-courses",
    );
  });

  it("opens the calendar subscription", async () => {
    const subscribe = vi.fn();
    const user = userEvent.setup();
    renderCard(vi.fn(), subscribe);
    await user.click(screen.getByRole("button", { name: "Export plan" }));
    await user.click(screen.getByRole("menuitem", { name: "Subscribe in a calendar app" }));
    expect(subscribe).toHaveBeenCalledOnce();
  });
});
