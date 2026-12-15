import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import AdminCatalogs from "./AdminCatalogs";
import type { AdminCatalog } from "@/lib/types";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  adminListCatalogs: vi.fn(),
  adminCreateCatalog: vi.fn(),
  adminReplaceCatalog: vi.fn(),
  adminDeleteCatalog: vi.fn(),
}));

const YTU: AdminCatalog = {
  id: 2,
  university: "Yıldız Teknik Üniversitesi",
  department: "Bilgisayar Mühendisliği",
  term: "2026-2027 Bahar",
  program: null,
  course_count: 240,
  source: "bologna.yildiz.edu.tr",
  updated_at: "2026-12-15T15:20:00Z",
  students: 3,
};
const result = (over = {}) => ({
  ...YTU,
  removed: { instructors: 2, completed_courses: 3 },
  ...over,
});
const jsonFile = () => new File(['{"courses": []}'], "dept.json", { type: "application/json" });

beforeEach(() => {
  vi.mocked(api.adminListCatalogs).mockReset().mockResolvedValue([YTU]);
  vi.mocked(api.adminCreateCatalog).mockReset();
  vi.mocked(api.adminReplaceCatalog).mockReset();
  vi.mocked(api.adminDeleteCatalog).mockReset();
});

describe("AdminCatalogs", () => {
  it("lists shared curricula with course and student counts", async () => {
    render(<AdminCatalogs />);
    expect(
      await screen.findByText("Yıldız Teknik Üniversitesi – Bilgisayar Mühendisliği"),
    ).toBeInTheDocument();
    expect(screen.getByText(/240 courses · used by 3 students/)).toBeInTheDocument();
  });

  it("adds a curriculum and says which personal data was not stored", async () => {
    // Arrange
    vi.mocked(api.adminCreateCatalog).mockResolvedValue(
      result({ id: 5, department: "Matematik", course_count: 80 }),
    );
    const user = userEvent.setup();
    render(<AdminCatalogs />);
    await screen.findByText(/240 courses/);
    // Act
    await user.type(screen.getByLabelText("University"), "Yıldız Teknik Üniversitesi");
    await user.type(screen.getByLabelText("Department"), "Matematik");
    await user.type(screen.getByLabelText("Term"), "2026-2027 Bahar");
    await user.upload(screen.getByLabelText("Curriculum file (JSON, PDF or Excel)"), jsonFile());
    await user.click(screen.getByRole("button", { name: "Add department curriculum" }));
    // Assert
    expect(api.adminCreateCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        university: "Yıldız Teknik Üniversitesi",
        department: "Matematik",
        source: "",
      }),
    );
    expect(await screen.findByText(/Added .*Matematik.*80 courses/)).toBeInTheDocument();
    expect(screen.getByText(/2 instructor names and 3 completed courses/)).toBeInTheDocument();
    expect(api.adminListCatalogs).toHaveBeenCalledTimes(2);
  });

  it("needs a file and shows field errors next to the inputs", async () => {
    vi.mocked(api.adminCreateCatalog).mockRejectedValue(
      new ApiError(409, {
        error:
          "Yıldız Teknik Üniversitesi – Bilgisayar Mühendisliği (2026-2027 Bahar) already exists.",
        details: [
          { field: "term", message: "This university, department and term already exist." },
        ],
      }),
    );
    const user = userEvent.setup();
    render(<AdminCatalogs />);
    await screen.findByText(/240 courses/);
    await user.click(screen.getByRole("button", { name: "Add department curriculum" }));
    expect(screen.getByText("Choose a curriculum file.")).toBeInTheDocument();
    expect(api.adminCreateCatalog).not.toHaveBeenCalled();
    await user.upload(screen.getByLabelText("Curriculum file (JSON, PDF or Excel)"), jsonFile());
    await user.click(screen.getByRole("button", { name: "Add department curriculum" }));
    expect(
      await screen.findAllByText("This university, department and term already exist."),
    ).not.toHaveLength(0);
    expect(screen.getByLabelText("Term")).toHaveAttribute("aria-invalid", "true");
  });

  it("replaces a curriculum's file", async () => {
    vi.mocked(api.adminReplaceCatalog).mockResolvedValue(
      result({ course_count: 241, removed: { instructors: 0, completed_courses: 0 } }),
    );
    const user = userEvent.setup();
    render(<AdminCatalogs />);
    await user.upload(await screen.findByLabelText(/Replace file/), jsonFile());
    expect(api.adminReplaceCatalog).toHaveBeenCalledWith(2, expect.any(File));
    expect(await screen.findByText(/Replaced .*241 courses\.$/)).toBeInTheDocument();
  });

  it("deletes only after confirming", async () => {
    vi.mocked(api.adminDeleteCatalog).mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<AdminCatalogs />);
    await user.click(await screen.findByRole("button", { name: /Delete Yıldız/ }));
    expect(api.adminDeleteCatalog).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: /Delete Yıldız/ }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(api.adminDeleteCatalog).toHaveBeenCalledWith(2);
    expect(await screen.findByText(/^Deleted .*keep their copy\.$/)).toBeInTheDocument();
  });
});
