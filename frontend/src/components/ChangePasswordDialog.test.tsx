import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import ChangePasswordDialog from "./ChangePasswordDialog";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  changePassword: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api.changePassword).mockReset();
});

async function fill(current: string, next: string, repeat = next) {
  const user = userEvent.setup();
  render(<ChangePasswordDialog onClose={vi.fn()} />);
  await user.type(screen.getByLabelText("Current password"), current);
  await user.type(screen.getByLabelText("New password"), next);
  await user.type(screen.getByLabelText("New password again"), repeat);
  await user.click(screen.getByRole("button", { name: "Change password" }));
}

describe("ChangePasswordDialog", () => {
  it("changes the password and says how many devices were logged out", async () => {
    vi.mocked(api.changePassword).mockResolvedValue({
      message: "Password changed.",
      other_sessions_ended: 2,
    });
    await fill("Secret123!", "New-Secret-456");
    expect(api.changePassword).toHaveBeenCalledWith("Secret123!", "New-Secret-456");
    expect(await screen.findByRole("dialog", { name: "Password changed" })).toHaveTextContent(
      "2 other devices were logged out.",
    );
  });

  it("checks that the new password was typed the same twice", async () => {
    await fill("Secret123!", "New-Secret-456", "New-Secret-457");
    expect(screen.getByText("The two new passwords are different.")).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it("puts a wrong current password under its field", async () => {
    vi.mocked(api.changePassword).mockImplementation(() =>
      Promise.reject(
        new ApiError(403, {
          error: "The current password is wrong.",
          details: [{ field: "current_password", message: "The current password is wrong." }],
        }),
      ),
    );
    await fill("nope", "New-Secret-456");
    expect(await screen.findByLabelText("Current password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByText("The current password is wrong.")).toBeInTheDocument();
  });

  it("shows how long to wait after too many tries", async () => {
    vi.mocked(api.changePassword).mockImplementation(() =>
      Promise.reject(new ApiError(429, { error: "Too many attempts." }, 42)),
    );
    await fill("nope", "New-Secret-456");
    expect(await screen.findByText("Try again in 42 seconds.")).toBeInTheDocument();
  });
});
