import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import ShareWithAdvisor from "./ShareWithAdvisor";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  listShares: vi.fn(),
  sharePlan: vi.fn(),
  revokeShare: vi.fn(),
}));

const LINK = {
  share_token: "tok-1",
  advisor: "hoca@yildiz.edu.tr",
  advisor_name: "Dr. Aydin",
  shared_at: "2026-12-15T09:30:00",
};

beforeEach(() => {
  vi.mocked(api.listShares).mockReset().mockResolvedValue([]);
  vi.mocked(api.sharePlan).mockReset();
  vi.mocked(api.revokeShare).mockReset();
});

describe("ShareWithAdvisor", () => {
  it("shares the plan with the typed advisor and lists them", async () => {
    // Arrange
    vi.mocked(api.sharePlan).mockResolvedValue({
      share_token: "tok-1",
      advisor: "hoca@yildiz.edu.tr",
      status: "shared",
    });
    const onShared = vi.fn();
    const user = userEvent.setup();
    render(<ShareWithAdvisor planId={4} onShared={onShared} />);
    expect(await screen.findByText("Nobody yet.")).toBeInTheDocument();
    vi.mocked(api.listShares).mockResolvedValue([LINK]);
    // Act
    await user.type(screen.getByLabelText("Advisor’s email"), "  hoca@yildiz.edu.tr ");
    await user.click(screen.getByRole("button", { name: "Share plan" }));
    // Assert
    expect(api.sharePlan).toHaveBeenCalledWith(4, "hoca@yildiz.edu.tr");
    expect(await screen.findByText("Shared with hoca@yildiz.edu.tr")).toBeInTheDocument();
    expect(screen.getByText(/\/advisor\/tok-1/)).toBeInTheDocument();
    expect(screen.getByText("Dr. Aydin")).toBeInTheDocument();
    expect(onShared).toHaveBeenCalledOnce();
  });

  it("says when the plan was already shared with that advisor", async () => {
    vi.mocked(api.listShares).mockResolvedValue([LINK]);
    vi.mocked(api.sharePlan).mockResolvedValue({
      share_token: "tok-1",
      advisor: "hoca@yildiz.edu.tr",
      status: "shared",
      already_shared: true,
    });
    const user = userEvent.setup();
    render(<ShareWithAdvisor planId={4} />);
    await user.type(await screen.findByLabelText("Advisor’s email"), "hoca@yildiz.edu.tr");
    await user.click(screen.getByRole("button", { name: "Share plan" }));
    expect(await screen.findByText("Already shared with hoca@yildiz.edu.tr")).toBeInTheDocument();
    expect(screen.getByText(/still in their advisor inbox/)).toBeInTheDocument();
  });

  it("stops sharing with one advisor", async () => {
    vi.mocked(api.listShares).mockResolvedValue([LINK]);
    vi.mocked(api.revokeShare).mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<ShareWithAdvisor planId={4} />);
    vi.mocked(api.listShares).mockResolvedValue([]);
    await user.click(await screen.findByRole("button", { name: "Stop sharing with Dr. Aydin" }));
    expect(api.revokeShare).toHaveBeenCalledWith(4, "tok-1");
    expect(await screen.findByText("Nobody yet.")).toBeInTheDocument();
  });

  it("shows why sharing failed", async () => {
    vi.mocked(api.sharePlan).mockRejectedValue(
      new ApiError(404, { error: "No advisor with this email address." }),
    );
    const user = userEvent.setup();
    render(<ShareWithAdvisor planId={4} />);
    await user.type(await screen.findByLabelText("Advisor’s email"), "nobody@yildiz.edu.tr");
    await user.click(screen.getByRole("button", { name: "Share plan" }));
    expect(await screen.findByText("No advisor with this email address.")).toBeInTheDocument();
  });

  it("needs an email before sharing", async () => {
    render(<ShareWithAdvisor planId={4} />);
    expect(await screen.findByRole("button", { name: "Share plan" })).toBeDisabled();
  });
});
