import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import AdvisorInbox from "./AdvisorInbox";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  sharedWithMe: vi.fn(),
}));

beforeEach(() => vi.mocked(api.sharedWithMe).mockReset());

describe("AdvisorInbox", () => {
  it("lists shared plans with student, semester and status, linking to the review page", async () => {
    vi.mocked(api.sharedWithMe).mockResolvedValue([
      {
        share_token: "tok/1",
        plan_id: 1,
        semester: "Fall 2026",
        status: "has_conflicts",
        student: { name: "Ece Yilmaz", student_number: "21011001" },
        shared_at: "2026-12-15T09:30:00",
      },
    ]);
    render(<AdvisorInbox />);
    const link = await screen.findByRole("link", { name: /Ece Yilmaz/ });
    expect(link).toHaveAttribute("href", "/advisor/tok%2F1");
    expect(link).toHaveTextContent("21011001");
    expect(link).toHaveTextContent("Fall 2026");
    expect(link).toHaveTextContent("Has conflicts");
  });

  it("says when nothing is shared yet", async () => {
    vi.mocked(api.sharedWithMe).mockResolvedValue([]);
    render(<AdvisorInbox />);
    expect(await screen.findByText("No plans shared with you yet.")).toBeInTheDocument();
  });
});
