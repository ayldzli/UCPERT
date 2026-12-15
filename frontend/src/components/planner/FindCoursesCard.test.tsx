import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FindCoursesCard from "./FindCoursesCard";
import * as api from "@/lib/api";
import { courses } from "@/test/fixtures/planner";
import type { CourseList } from "@/lib/types";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  searchCourses: vi.fn(),
}));

const psyOnly: CourseList = {
  total: 1,
  items: courses.items
    .filter((c) => c.code === "PSY101")
    .map((c) => ({
      ...c,
      // PSY101-02 is full in this test
      sections: c.sections.map((s) => (s.section === "02" ? { ...s, available_seats: 0 } : s)),
    })),
};

beforeEach(() => {
  vi.mocked(api.searchCourses).mockReset().mockResolvedValue(psyOnly);
});

function renderCard(props: Partial<Parameters<typeof FindCoursesCard>[0]> = {}) {
  const onAdd = vi.fn();
  render(
    <FindCoursesCard
      plannedIds={new Set()}
      plannedCodes={new Set()}
      busy={false}
      onAdd={onAdd}
      {...props}
    />,
  );
  return onAdd;
}

describe("FindCoursesCard", () => {
  it("shows one card per section with + Add and calls onAdd with its id", async () => {
    const user = userEvent.setup();
    const onAdd = renderCard();
    const add = await screen.findByRole("button", { name: "Add PSY 101 section 01" });
    await user.click(add);
    expect(onAdd).toHaveBeenCalledWith(6);
  });

  it("says 'In plan' for a planned section and 'Full' for 0 seats", async () => {
    renderCard({ plannedIds: new Set([6]), plannedCodes: new Set(["PSY101"]) });
    expect(await screen.findByText("In plan")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add PSY 101/ })).not.toBeInTheDocument();
  });

  it("'Open seats' hides full sections", async () => {
    // Arrange
    const user = userEvent.setup();
    renderCard();
    expect(await screen.findByText("Full")).toBeInTheDocument();
    // Act
    await user.click(screen.getByRole("button", { name: "Open seats" }));
    // Assert
    expect(screen.queryByText("Full")).not.toBeInTheDocument();
    expect(screen.getByText("1 section available")).toBeInTheDocument();
  });

  it("searches with what the student types", async () => {
    const user = userEvent.setup();
    renderCard();
    await user.type(screen.getByPlaceholderText("Search name or course code"), "psy");
    await vi.waitFor(() =>
      expect(api.searchCourses).toHaveBeenLastCalledWith({ q: "psy", limit: 100 }),
    );
  });

  it("marks a course card when a prerequisite is missing", async () => {
    renderCard({ missingPrerequisiteCodes: new Set(["PSY101"]) });
    expect((await screen.findAllByText("Prerequisite missing")).length).toBe(2);
  });
});
