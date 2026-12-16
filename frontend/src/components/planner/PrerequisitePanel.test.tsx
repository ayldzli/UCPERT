import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PrerequisitePanel from "./PrerequisitePanel";
import type { PrerequisiteReport } from "@/lib/types";

describe("PrerequisitePanel", () => {
  it("shows every unmet prerequisite warning", () => {
    const report: PrerequisiteReport = {
      plan_id: 1,
      all_met: false,
      warnings: [
        {
          course: "CS341",
          requires: "CS201",
          min_grade: "DD",
          reason: "not_taken",
          actual_grade: null,
          message: "CS341 requires CS201, which you have not completed.",
        },
        {
          course: "CS341",
          requires: "MATH221",
          min_grade: "DD",
          reason: "grade_too_low",
          actual_grade: "FF",
          message: "CS341 requires MATH221 with a minimum grade of DD.",
        },
      ],
    };
    render(<PrerequisitePanel report={report} />);
    expect(
      screen.getByText("CS341 requires CS201, which you have not completed."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("CS341 requires MATH221 with a minimum grade of DD."),
    ).toBeInTheDocument();
  });

  it("shows success when every prerequisite is met", () => {
    render(<PrerequisitePanel report={{ plan_id: 1, all_met: true, warnings: [] }} />);
    expect(screen.getByText("All prerequisites met")).toBeInTheDocument();
  });

  it("renders nothing while the prerequisite report is unavailable", () => {
    const { container } = render(<PrerequisitePanel report={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
