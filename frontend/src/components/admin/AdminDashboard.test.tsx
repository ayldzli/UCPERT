import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import AdminDashboard from "./AdminDashboard";
import type { AdminUser } from "@/lib/types";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  adminStats: vi.fn(),
  adminUsers: vi.fn(),
  adminCreateUser: vi.fn(),
  adminDeleteUser: vi.fn(),
  adminLogoutUser: vi.fn(),
  adminAudit: vi.fn(),
}));

const user = (over: Partial<AdminUser>): AdminUser => ({
  id: 2,
  email: "ece@std.yildiz.edu.tr",
  full_name: "Ece Yilmaz",
  role: "student",
  student_number: "21011001",
  department: null,
  created_at: "2026-12-01T10:00:00",
  plan_count: 2,
  upload_count: 1,
  ...over,
});
const ECE = user({});
const ADMIN = user({
  id: 1,
  email: "admin@yildiz.edu.tr",
  full_name: "Admin",
  role: "admin",
  student_number: null,
});

beforeEach(() => {
  vi.mocked(api.adminStats)
    .mockReset()
    .mockResolvedValue({
      users: { total: 3, student: 1, advisor: 1, admin: 1 },
      curriculum_uploads: { active: 1, failed: 2 },
      plans: { valid_draft: 1, has_conflicts: 1 },
      active_share_links: 1,
    });
  vi.mocked(api.adminUsers)
    .mockReset()
    .mockResolvedValue({ total: 2, items: [ECE, ADMIN] });
  vi.mocked(api.adminAudit)
    .mockReset()
    .mockResolvedValue({
      total: 1,
      items: [
        {
          id: 9,
          admin: "admin@yildiz.edu.tr",
          action: "create_user",
          target: "hoca@yildiz.edu.tr",
          details: "advisor",
          at: "2026-12-15T10:00:00",
        },
      ],
    });
  for (const fn of [api.adminCreateUser, api.adminDeleteUser, api.adminLogoutUser])
    vi.mocked(fn).mockReset();
});

describe("AdminDashboard", () => {
  it("shows the stats, users and audit log", async () => {
    render(<AdminDashboard />);
    expect(await screen.findByText("1 students · 1 advisors · 1 admins")).toBeInTheDocument();
    expect(screen.getByText("2 failed uploads")).toBeInTheDocument();
    expect(await screen.findByText("Ece Yilmaz")).toBeInTheDocument();
    expect(screen.getByText("2 users")).toBeInTheDocument();
    expect(screen.getByText("Created user").closest("li")).toHaveTextContent(
      "Created user hoca@yildiz.edu.tr",
    );
    // admins cannot be deleted or logged out from here
    expect(
      screen.queryByRole("button", { name: "Delete admin@yildiz.edu.tr" }),
    ).not.toBeInTheDocument();
  });

  it("searches by text and role", async () => {
    const u = userEvent.setup();
    render(<AdminDashboard />);
    await screen.findByText("Ece Yilmaz");
    await u.type(screen.getByLabelText("Search name, email or student number"), " ece ");
    await u.selectOptions(screen.getByLabelText("Role", { selector: "#user-role" }), "student");
    await u.click(screen.getByRole("button", { name: "Search" }));
    expect(api.adminUsers).toHaveBeenLastCalledWith({
      q: "ece",
      role: "student",
      limit: 20,
      offset: 0,
    });
  });

  it("deletes a user after confirming and refreshes everything", async () => {
    vi.mocked(api.adminDeleteUser).mockResolvedValue(undefined);
    const u = userEvent.setup();
    render(<AdminDashboard />);
    await u.click(await screen.findByRole("button", { name: "Delete ece@std.yildiz.edu.tr" }));
    const dialog = screen.getByRole("dialog", { name: "Delete ece@std.yildiz.edu.tr?" });
    await u.click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(api.adminDeleteUser).toHaveBeenCalledWith(2);
    expect(
      await screen.findByText("Deleted ece@std.yildiz.edu.tr and all their data."),
    ).toBeInTheDocument();
    expect(api.adminStats).toHaveBeenCalledTimes(2);
    expect(api.adminAudit).toHaveBeenCalledTimes(2);
  });

  it("logs a user out everywhere", async () => {
    vi.mocked(api.adminLogoutUser).mockResolvedValue({ ended_sessions: 3 });
    const u = userEvent.setup();
    render(<AdminDashboard />);
    await u.click(await screen.findByRole("button", { name: "Log out ece@std.yildiz.edu.tr" }));
    await u.click(screen.getByRole("button", { name: "Log out everywhere" }));
    expect(
      await screen.findByText("Logged out ece@std.yildiz.edu.tr on 3 devices."),
    ).toBeInTheDocument();
  });

  it("creates an advisor and shows field errors", async () => {
    vi.mocked(api.adminCreateUser)
      .mockImplementationOnce(() =>
        Promise.reject(
          new ApiError(409, {
            error: "An account with this email already exists.",
            details: [{ field: "email", message: "Already registered." }],
          }),
        ),
      )
      .mockResolvedValueOnce(user({ id: 5, email: "hoca@yildiz.edu.tr", role: "advisor" }));
    const u = userEvent.setup();
    render(<AdminDashboard />);
    await screen.findByText("Ece Yilmaz");
    await u.type(screen.getByLabelText("Email"), "hoca@yildiz.edu.tr");
    await u.type(screen.getByLabelText("Full name"), "Dr. Aydin");
    await u.type(screen.getByLabelText("Password"), "Advisor-Pass-1");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Already registered.")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(api.adminCreateUser).toHaveBeenLastCalledWith(
      expect.objectContaining({
        email: "hoca@yildiz.edu.tr",
        full_name: "Dr. Aydin",
        role: "advisor",
      }),
    );
    expect(await screen.findByText("Created advisor hoca@yildiz.edu.tr.")).toBeInTheDocument();
  });

  it("counts a role with no accounts as 0", async () => {
    vi.mocked(api.adminStats).mockResolvedValue({
      users: { total: 2, student: 1, admin: 1 },
      curriculum_uploads: {},
      plans: {},
      active_share_links: 0,
    });
    render(<AdminDashboard />);
    expect(await screen.findByText("1 students · 0 advisors · 1 admins")).toBeInTheDocument();
    expect(screen.getByText("0 failed uploads")).toBeInTheDocument();
  });
});
