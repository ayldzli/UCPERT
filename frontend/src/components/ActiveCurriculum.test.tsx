import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import ActiveCurriculum from "@/components/ActiveCurriculum";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  activeCurriculum: vi.fn(),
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
    expect(await screen.findByText("No curriculum uploaded yet.")).toBeInTheDocument();
  });
});
