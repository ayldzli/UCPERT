import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import GraduationProgress from "./GraduationProgress";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import type { GraduationProgress as Progress } from "@/lib/types";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  graduationProgress: vi.fn(),
  listPlans: vi.fn(),
}));

const sample: Progress = {
  program: "Computer Engineering (B.Sc.)",
  plan_id: null,
  credits: { done: 11, planned: 0, total: 34, percent: 32 },
  required: {
    courses: [
      {
        code: "CS101",
        title: "Introduction to Programming",
        credits: 4,
        status: "done",
        grade: "BB",
      },
      { code: "CS201", title: "Data Structures", credits: 4, status: "remaining", grade: null },
      { code: "MATH221", title: "Calculus II", credits: 4, status: "retake", grade: "FF" },
    ],
    done: 1,
    planned: 0,
    retake: 1,
    remaining: 1,
  },
  electives: { done: 3, planned: 0, needed: 9, remaining: 6 },
  complete: false,
  defined_in_file: true,
};

beforeEach(() => {
  vi.mocked(api.graduationProgress).mockReset().mockResolvedValue(sample);
  vi.mocked(api.listPlans)
    .mockReset()
    .mockResolvedValue([{ id: 5, semester: "Fall 2026", status: "valid_draft" } as never]);
});

describe("GraduationProgress", () => {
  it("shows credits, electives and required courses with their status", async () => {
    render(<GraduationProgress refreshKey={0} />);
    expect(await screen.findByText("11 of 34")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Credits done" })).toHaveAttribute(
      "aria-valuenow",
      "11",
    );
    expect(screen.getByText("3 of 9")).toBeInTheDocument();
    expect(screen.getByText("1 of 3 done · 1 to retake")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    // Retake first, then remaining, then done.
    expect(items[0]).toHaveTextContent("MATH 221");
    expect(items[0]).toHaveTextContent("Retake (FF)");
    expect(items[1]).toHaveTextContent("Remaining");
    expect(items[2]).toHaveTextContent("Done (BB)");
    expect(screen.queryByText("All requirements met")).not.toBeInTheDocument();
  });

  it("counts a chosen plan", async () => {
    const user = userEvent.setup();
    render(<GraduationProgress refreshKey={0} />);
    await screen.findByText("11 of 34");
    vi.mocked(api.graduationProgress).mockResolvedValue({
      ...sample,
      plan_id: 5,
      credits: { ...sample.credits, planned: 4 },
      required: {
        ...sample.required,
        courses: sample.required.courses.map((c) =>
          c.code === "CS201" ? { ...c, status: "planned" as const } : c,
        ),
        planned: 1,
        remaining: 0,
      },
    });
    await user.selectOptions(await screen.findByLabelText("Count plan"), "5");
    expect(api.graduationProgress).toHaveBeenLastCalledWith(5);
    expect(await screen.findByText(/\+4 in plan/)).toBeInTheDocument();
    const cs201 = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("CS 201"))!;
    expect(within(cs201).getByText(/In plan/)).toBeInTheDocument();
  });

  it("celebrates when complete and explains a file without a graduation block", async () => {
    vi.mocked(api.graduationProgress).mockResolvedValue({
      ...sample,
      complete: true,
      defined_in_file: false,
    });
    render(<GraduationProgress refreshKey={0} />);
    expect(await screen.findByText("All requirements met")).toBeInTheDocument();
    expect(screen.getByText(/has no graduation block/)).toBeInTheDocument();
  });

  it("shows nothing without a curriculum", async () => {
    vi.mocked(api.graduationProgress).mockImplementation(() =>
      Promise.reject(new ApiError(404, { error: "No curriculum uploaded yet." })),
    );
    const { container } = render(<GraduationProgress refreshKey={0} />);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
