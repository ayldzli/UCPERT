import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PlannerPage from "@/app/planner/page";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import {
  alternatives,
  conflicts,
  courses,
  noConflicts,
  overlap409,
  plans,
  prerequisites,
  timetableClean,
  timetableConflict,
} from "@/test/fixtures/planner";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("@/components/RequireAuth", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  listPlans: vi.fn(),
  getTimetable: vi.fn(),
  getConflicts: vi.fn(),
  getPrerequisites: vi.fn(),
  getAlternatives: vi.fn(),
  getElectives: vi.fn(),
  searchCourses: vi.fn(),
  addSection: vi.fn(),
  removeSection: vi.fn(),
  createPlan: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api.listPlans).mockReset().mockResolvedValue(plans);
  vi.mocked(api.getTimetable).mockReset().mockResolvedValue(timetableClean);
  vi.mocked(api.getConflicts).mockReset().mockResolvedValue(noConflicts);
  vi.mocked(api.getPrerequisites).mockReset().mockResolvedValue(prerequisites);
  vi.mocked(api.getAlternatives).mockReset().mockResolvedValue(alternatives);
  vi.mocked(api.getElectives).mockReset().mockResolvedValue({
    available: true,
    suggestions: [],
  });
  vi.mocked(api.searchCourses).mockReset().mockResolvedValue(courses);
  vi.mocked(api.addSection).mockReset();
  vi.mocked(api.removeSection).mockReset().mockResolvedValue(undefined);
});

describe("Planner page", () => {
  it("a 409 overlap on Add opens the 'Resolve a time conflict' sheet", async () => {
    // Arrange
    const user = userEvent.setup();
    vi.mocked(api.addSection).mockRejectedValue(new ApiError(409, overlap409));
    render(<PlannerPage />);
    await user.click(await screen.findByRole("button", { name: /View all/ }));
    // Act
    await user.click(await screen.findByRole("button", { name: "Add PSY 101 section 01" }));
    // Assert
    const dialog = await screen.findByRole("dialog", { name: "Resolve a time conflict" });
    expect(
      within(dialog).getByText("These courses overlap for 30 minutes on Tuesday and Thursday."),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Add anyway" })).toBeInTheDocument();
  });

  it("'Add anyway' sends force=true", async () => {
    const user = userEvent.setup();
    vi.mocked(api.addSection).mockRejectedValueOnce(new ApiError(409, overlap409));
    render(<PlannerPage />);
    await user.click(await screen.findByRole("button", { name: /View all/ }));
    await user.click(await screen.findByRole("button", { name: "Add PSY 101 section 01" }));
    vi.mocked(api.addSection).mockResolvedValueOnce({ plan: timetableConflict, conflicts: [] });
    await user.click(await screen.findByRole("button", { name: "Add anyway" }));
    expect(api.addSection).toHaveBeenLastCalledWith(plans[0].id, 6, true);
  });

  it("switching a conflicting section removes the old one and adds the new one", async () => {
    // Arrange – the plan has the MATH221 / PSY101 conflict
    const user = userEvent.setup();
    vi.mocked(api.getTimetable).mockResolvedValue(timetableConflict);
    vi.mocked(api.getConflicts).mockResolvedValue(conflicts);
    vi.mocked(api.addSection).mockResolvedValue({ plan: timetableClean, conflicts: [] });
    render(<PlannerPage />);
    // Act
    await user.click(
      await screen.findByRole("button", { name: "Switch section to PSY 101 section 02" }),
    );
    // Assert
    expect(api.removeSection).toHaveBeenCalledWith(plans[0].id, 6);
    expect(api.addSection).toHaveBeenCalledWith(plans[0].id, 7);
  });

  it("puts the old section back if adding the new one fails", async () => {
    const user = userEvent.setup();
    vi.mocked(api.getTimetable).mockResolvedValue(timetableConflict);
    vi.mocked(api.getConflicts).mockResolvedValue(conflicts);
    vi.mocked(api.addSection)
      .mockRejectedValueOnce(new ApiError(503, { error: "Could not update the plan." }))
      .mockResolvedValueOnce({ plan: timetableConflict, conflicts: [] });
    render(<PlannerPage />);
    await user.click(
      await screen.findByRole("button", { name: "Switch section to PSY 101 section 02" }),
    );
    expect(await screen.findByText("Could not update the plan.")).toBeInTheDocument();
    expect(api.addSection).toHaveBeenLastCalledWith(plans[0].id, 6, true);
  });

  it("offers to create a plan when the student has none", async () => {
    vi.mocked(api.listPlans).mockResolvedValue([]);
    render(<PlannerPage />);
    expect(await screen.findByRole("heading", { name: "Create your plan" })).toBeInTheDocument();
  });
});
