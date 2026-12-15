import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import CompletedCoursesEditor, { normaliseCode } from "./CompletedCoursesEditor";
import type { CompletedCourses } from "@/lib/types";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getCompletedCourses: vi.fn(),
  saveCompletedCourses: vi.fn(),
}));

const GRADES = ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"] as const;
const LOADED: CompletedCourses = {
  items: [
    { code: "BLM1011", grade: "BB", title: "Bilgisayar Bilimlerine Giriş" },
    { code: "MAT1071", grade: "CC", title: null },
  ],
  grades: [...GRADES],
};

beforeEach(() => {
  vi.mocked(api.getCompletedCourses).mockReset().mockResolvedValue(LOADED);
  vi.mocked(api.saveCompletedCourses).mockReset();
});

describe("CompletedCoursesEditor", () => {
  it("lists completed courses with titles and grades", async () => {
    render(<CompletedCoursesEditor />);
    expect(await screen.findByText("Bilgisayar Bilimlerine Giriş")).toBeInTheDocument();
    expect(screen.getByLabelText("Grade for BLM1011")).toHaveValue("BB");
    expect(screen.getByLabelText("Grade for MAT1071")).toHaveValue("CC");
    expect(screen.getByRole("button", { name: "Save completed courses" })).toBeDisabled();
  });

  it("adds, regrades and removes rows, then saves the whole list", async () => {
    // Arrange
    vi.mocked(api.saveCompletedCourses).mockResolvedValue({
      items: [
        { code: "BLM1012", grade: "AA", title: null },
        { code: "BLM1011", grade: "BA", title: null },
      ],
      grades: [...GRADES],
    });
    const user = userEvent.setup();
    render(<CompletedCoursesEditor />);
    await screen.findByText("BLM1011");
    // Act
    await user.type(screen.getByLabelText("Course code"), " blm 1012 ");
    await user.selectOptions(screen.getByLabelText("Grade"), "AA");
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.selectOptions(screen.getByLabelText("Grade for BLM1011"), "BA");
    await user.click(screen.getByRole("button", { name: "Remove MAT1071" }));
    expect(screen.getByText("You have unsaved changes.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save completed courses" }));
    // Assert
    expect(api.saveCompletedCourses).toHaveBeenCalledWith([
      { code: "BLM1011", grade: "BA" },
      { code: "BLM1012", grade: "AA" },
    ]);
    expect(await screen.findByText("Completed courses saved")).toBeInTheDocument();
  });

  it("adding a code that is already listed changes its grade instead of duplicating it", async () => {
    const user = userEvent.setup();
    render(<CompletedCoursesEditor />);
    await screen.findByText("BLM1011");
    await user.type(screen.getByLabelText("Course code"), "BLM1011");
    await user.selectOptions(screen.getByLabelText("Grade"), "DD");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getAllByText("BLM1011")).toHaveLength(1);
    expect(screen.getByLabelText("Grade for BLM1011")).toHaveValue("DD");
  });

  it("checks the code and grade before adding", async () => {
    const user = userEvent.setup();
    render(<CompletedCoursesEditor />);
    await screen.findByText("BLM1011");
    await user.type(screen.getByLabelText("Course code"), "not a code");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("Use a course code like CS101 or BLM1011.")).toBeInTheDocument();
    expect(screen.getByLabelText("Course code")).toHaveAttribute("aria-invalid", "true");
    await user.clear(screen.getByLabelText("Course code"));
    await user.type(screen.getByLabelText("Course code"), "BLM2512");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("Choose a grade.")).toBeInTheDocument();
    expect(within(screen.getByRole("list")).queryByText("BLM2512")).not.toBeInTheDocument();
  });

  it("shows the server's row errors when saving fails", async () => {
    vi.mocked(api.saveCompletedCourses).mockRejectedValue(
      new ApiError(400, {
        error: "Some completed courses are invalid.",
        details: [{ field: "courses[0].grade", message: "Choose a letter grade from AA to FF." }],
      }),
    );
    const user = userEvent.setup();
    render(<CompletedCoursesEditor />);
    await user.click(await screen.findByRole("button", { name: "Remove MAT1071" }));
    await user.click(screen.getByRole("button", { name: "Save completed courses" }));
    expect(await screen.findByText("Some completed courses are invalid.")).toBeInTheDocument();
    expect(screen.getByText(/Choose a letter grade from AA to FF/)).toBeInTheDocument();
  });

  it.each([
    [" cs 101 ", "CS101"],
    ["blm1011", "BLM1011"],
  ])("normalises %j to %s like the server", (raw, clean) => {
    expect(normaliseCode(raw)).toBe(clean);
  });
});
