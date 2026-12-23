import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import ForgotPasswordForm from "./ForgotPasswordForm";
import ResetPasswordForm from "./ResetPasswordForm";
import VerifyEmail from "./VerifyEmail";
import VerifyEmailBanner from "./VerifyEmailBanner";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  requestPasswordReset: vi.fn(),
  confirmPasswordReset: vi.fn(),
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
}));

const auth = vi.hoisted(() => ({ value: { user: null as unknown, refresh: vi.fn() } }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth.value }));

const SENT = "If an account exists for this email address, we sent a link to reset the password.";
const INVALID = "This reset link is invalid or has expired. Request a new one.";
const reject = (e: unknown) => () => Promise.reject(e);

beforeEach(() => {
  for (const fn of [
    api.requestPasswordReset,
    api.confirmPasswordReset,
    api.verifyEmail,
    api.resendVerification,
  ]) {
    vi.mocked(fn).mockReset();
  }
  auth.value = { user: null, refresh: vi.fn() };
});

describe("ForgotPasswordForm", () => {
  it("asks for a link and shows the same answer for every address", async () => {
    vi.mocked(api.requestPasswordReset).mockResolvedValue({ message: SENT, expires_minutes: 45 });
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("Email"), " ece@std.yildiz.edu.tr ");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(api.requestPasswordReset).toHaveBeenCalledWith("ece@std.yildiz.edu.tr");
    expect(await screen.findByText(/we sent a link to reset the password/)).toBeInTheDocument();
    // the link lifetime comes from the backend's setting, not a fixed "30 minutes"
    expect(screen.getByText(/The link works once, for 45 minutes\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to log in" })).toHaveAttribute("href", "/login");
  });
});

describe("ResetPasswordForm", () => {
  async function submit(token: string, next: string, repeat = next) {
    const user = userEvent.setup();
    render(<ResetPasswordForm token={token} />);
    await user.type(screen.getByLabelText("New password"), next);
    await user.type(screen.getByLabelText("New password again"), repeat);
    await user.click(screen.getByRole("button", { name: "Set new password" }));
  }

  it("sets the new password and sends the user to log in", async () => {
    vi.mocked(api.confirmPasswordReset).mockResolvedValue({ message: "Password changed." });
    await submit("tok", "Fresh-Start-2027");
    expect(api.confirmPasswordReset).toHaveBeenCalledWith("tok", "Fresh-Start-2027");
    expect(await screen.findByText("Password changed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("catches different passwords before sending", async () => {
    await submit("tok", "Fresh-Start-2027", "Fresh-Start-2028");
    expect(screen.getByText("The two new passwords are different.")).toBeInTheDocument();
    expect(api.confirmPasswordReset).not.toHaveBeenCalled();
  });

  it("explains an expired link and offers a new one", async () => {
    vi.mocked(api.confirmPasswordReset).mockImplementation(
      reject(
        new ApiError(400, { error: INVALID, details: [{ field: "token", message: INVALID }] }),
      ),
    );
    await submit("old", "Fresh-Start-2027");
    expect(await screen.findByText("This link does not work")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("shows a refused password under the field", async () => {
    vi.mocked(api.confirmPasswordReset).mockImplementation(
      reject(
        new ApiError(400, {
          error: "The new password is not allowed.",
          details: [{ field: "new_password", message: "Use at least 8 characters." }],
        }),
      ),
    );
    await submit("tok", "short");
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toHaveAttribute("aria-invalid", "true");
  });

  it("without a token says the link is incomplete", () => {
    render(<ResetPasswordForm token="" />);
    expect(screen.getByText(/The link is incomplete/)).toBeInTheDocument();
  });
});

describe("VerifyEmail", () => {
  it("confirms the address once and refreshes the user", async () => {
    vi.mocked(api.verifyEmail).mockResolvedValue({ message: "Email address confirmed." });
    auth.value = { user: { email: "ece@std.yildiz.edu.tr" }, refresh: vi.fn() };
    const { rerender } = render(<VerifyEmail token="tok" />);
    expect(await screen.findByText("Email address confirmed")).toBeInTheDocument();
    rerender(<VerifyEmail token="tok" />);
    expect(api.verifyEmail).toHaveBeenCalledTimes(1);
    expect(auth.value.refresh).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Continue to UCPERT" })).toHaveAttribute("href", "/");
  });

  it("explains a used link", async () => {
    const msg = "This verification link is invalid or was already used.";
    vi.mocked(api.verifyEmail).mockImplementation(
      reject(new ApiError(400, { error: msg, details: [{ field: "token", message: msg }] })),
    );
    render(<VerifyEmail token="tok" />);
    expect(await screen.findByText(/already used/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toBeInTheDocument();
  });
});

describe("VerifyEmailBanner", () => {
  it("shows only for an unconfirmed address and resends the link", async () => {
    vi.mocked(api.resendVerification).mockResolvedValue({ message: "Verification email sent." });
    auth.value = {
      user: { email: "ece@std.yildiz.edu.tr", email_verified: false },
      refresh: vi.fn(),
    };
    const user = userEvent.setup();
    render(<VerifyEmailBanner />);
    expect(screen.getByRole("region", { name: "Email confirmation" })).toHaveTextContent(
      "ece@std.yildiz.edu.tr",
    );
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(await screen.findByText("Sent – check your inbox.")).toBeInTheDocument();
  });

  it("says how long to wait after a recent email", async () => {
    vi.mocked(api.resendVerification).mockImplementation(
      reject(new ApiError(429, { error: "Wait." }, 42)),
    );
    auth.value = { user: { email: "e@x.tr", email_verified: false }, refresh: vi.fn() };
    const user = userEvent.setup();
    render(<VerifyEmailBanner />);
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(
      await screen.findByText("An email was just sent. Try again in 42 seconds."),
    ).toBeInTheDocument();
  });

  it.each([
    ["confirmed", { email: "e@x.tr", email_verified: true }],
    ["older account without the field", { email: "e@x.tr" }],
    ["logged out", null],
  ])("is hidden when %s", (_, u) => {
    auth.value = { user: u, refresh: vi.fn() };
    const { container } = render(<VerifyEmailBanner />);
    expect(container).toBeEmptyDOMElement();
  });
});
