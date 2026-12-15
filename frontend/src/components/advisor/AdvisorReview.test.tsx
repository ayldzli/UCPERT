import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import AdvisorReview from "./AdvisorReview";
import { conflicts, timetableConflict } from "@/test/fixtures/planner";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getSharedPlan: vi.fn(),
  submitReview: vi.fn(),
}));

const SHARED = {
  student: { name: "Ece Yilmaz", student_number: "21011001" },
  timetable: { ...timetableConflict, status: "shared" as const, advisor_comment: null },
  conflicts,
  prerequisite_warnings: [
    {
      course: "CS201",
      requires: "CS101",
      min_grade: "DD",
      reason: "not_taken" as const,
      actual_grade: null,
      message: "CS201 requires CS101 (min. DD) – not taken yet.",
    },
  ],
};

beforeEach(() => {
  vi.mocked(api.getSharedPlan).mockReset().mockResolvedValue(SHARED);
  vi.mocked(api.submitReview).mockReset();
});

describe("AdvisorReview", () => {
  it("shows the student's plan read-only with conflicts and prerequisite warnings", async () => {
    render(<AdvisorReview token="tok-1" />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Ece Yilmaz" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Shared")).toBeInTheDocument();
    expect(screen.getByText(/course conflict/)).toBeInTheDocument();
    expect(screen.getByText("CS201 requires CS101 (min. DD) – not taken yet.")).toBeInTheDocument();
    // read-only: course blocks are not buttons
    expect(screen.queryByRole("button", { name: /^MATH 221/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Advisor inbox/ })).toHaveAttribute("href", "/advisor");
  });

  it("sends the review and marks the plan Reviewed", async () => {
    vi.mocked(api.submitReview).mockResolvedValue({ plan_id: 1, status: "reviewed" });
    const user = userEvent.setup();
    render(<AdvisorReview token="tok-1" />);
    await user.type(
      await screen.findByLabelText(/Comment for Ece Yilmaz/),
      "  Swap PSY101 to section 02. ",
    );
    await user.click(screen.getByRole("button", { name: "Send review" }));
    expect(api.submitReview).toHaveBeenCalledWith("tok-1", "Swap PSY101 to section 02.");
    expect(await screen.findByText("Review sent")).toBeInTheDocument();
    expect(screen.getByText("Reviewed")).toBeInTheDocument();
  });

  it("explains a link that is no longer shared", async () => {
    vi.mocked(api.getSharedPlan).mockRejectedValue(
      new ApiError(404, { error: "This share link was revoked." }),
    );
    render(<AdvisorReview token="tok-1" />);
    expect(await screen.findByText("This share link was revoked.")).toBeInTheDocument();
  });
});
