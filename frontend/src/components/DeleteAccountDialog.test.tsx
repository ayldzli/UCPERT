import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api";
import DeleteAccountDialog from "@/components/DeleteAccountDialog";

const deleteAccount = vi.fn();
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ deleteAccount }) }));

beforeEach(() => {
  deleteAccount.mockReset();
});

describe("DeleteAccountDialog", () => {
  it("explains what is deleted and that it cannot be undone", () => {
    render(<DeleteAccountDialog onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { name: "Delete your account?" });
    expect(dialog).toHaveTextContent("cannot be undone");
    expect(dialog).toHaveTextContent("plans");
    expect(screen.getByRole("button", { name: "Delete account" })).toBeDisabled();
  });

  it("shows the 403 message under the password field for a wrong password", async () => {
    // Arrange
    const user = userEvent.setup();
    deleteAccount.mockRejectedValue(
      new ApiError(403, {
        error: "Wrong password.",
        details: [{ field: "password", message: "Enter your current password to confirm." }],
      }),
    );
    render(<DeleteAccountDialog onClose={vi.fn()} />);
    // Act
    await user.type(screen.getByLabelText("Current password"), "nope");
    await user.click(screen.getByRole("button", { name: "Delete account" }));
    // Assert
    expect(await screen.findByText("Enter your current password to confirm.")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(deleteAccount).toHaveBeenCalledWith("nope");
  });

  it("shows the 429 message with the wait time", async () => {
    const user = userEvent.setup();
    deleteAccount.mockRejectedValue(
      new ApiError(429, { error: "Too many failed attempts. Try again in a minute." }, 42),
    );
    render(<DeleteAccountDialog onClose={vi.fn()} />);
    await user.type(screen.getByLabelText("Current password"), "nope");
    await user.click(screen.getByRole("button", { name: "Delete account" }));
    expect(await screen.findByText(/Too many failed attempts/)).toBeInTheDocument();
    expect(screen.getByText("Try again in 42 seconds.")).toBeInTheDocument();
  });

  it("closes with Cancel and with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<DeleteAccountDialog onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(deleteAccount).not.toHaveBeenCalled();
  });
});
