import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import ActiveCurriculum from "@/components/ActiveCurriculum";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  activeCurriculum: vi.fn(),
  selectCatalog: vi.fn(),
}));

describe("ActiveCurriculum", () => {
  it("shows file, programme and course count", async () => {
    vi.mocked(api.activeCurriculum).mockResolvedValue({
      upload_id: 3,
      filename: "c.json",
      format: "JSON",
      program: "Computer Engineering (B.Sc.)",
      status: "active",
      course_count: 12,
      catalog: null,
    });
    render(<ActiveCurriculum refreshKey={0} />);
    expect(await screen.findByText("c.json")).toBeInTheDocument();
    expect(screen.getByText("Computer Engineering (B.Sc.)")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("says so when no curriculum was uploaded yet (404)", async () => {
    vi.mocked(api.activeCurriculum).mockRejectedValue(
      new ApiError(404, {
        error: "No curriculum uploaded yet. Upload a JSON, PDF or Excel (.xlsx) curriculum first.",
      }),
    );
    render(<ActiveCurriculum refreshKey={0} />);
    expect(await screen.findByText("No curriculum chosen or uploaded yet.")).toBeInTheDocument();
  });

  it("names the department curriculum and offers a newer version", async () => {
    const catalog = {
      id: 2,
      university: "Yıldız Teknik Üniversitesi",
      department: "Bilgisayar Mühendisliği",
      term: "2026-2027 Bahar",
      program: null,
      course_count: 240,
      source: "bologna.yildiz.edu.tr",
      updated_at: "2026-12-15T15:20:00Z",
      removed: false as const,
      update_available: true,
    };
    vi.mocked(api.activeCurriculum).mockResolvedValue({
      upload_id: 9,
      filename: "Yıldız Teknik Üniversitesi – Bilgisayar Mühendisliği (2026-2027 Bahar)",
      format: "CATALOG",
      program: "Bilgisayar Mühendisliği",
      status: "active",
      course_count: 240,
      catalog,
    });
    vi.mocked(api.selectCatalog).mockResolvedValue({} as never);
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<ActiveCurriculum refreshKey={0} onChanged={onChanged} />);
    expect(await screen.findByText("Department")).toBeInTheDocument();
    expect(screen.getByText("bologna.yildiz.edu.tr")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Use the new version" }));
    expect(api.selectCatalog).toHaveBeenCalledWith(2);
    expect(onChanged).toHaveBeenCalledOnce();
  });
});
