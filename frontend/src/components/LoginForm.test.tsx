import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api";
import LoginForm from "@/components/LoginForm";

const push = vi.fn();
const login = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ login }) }));

beforeEach(() => {
  push.mockReset();
  login.mockReset();
});

describe("LoginForm", () => {
  it("keeps the Log in button disabled until both fields are filled", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<LoginForm />);
    const button = screen.getByRole("button", { name: "Log in" });
    expect(button).toBeDisabled();
    // Act
    await user.type(screen.getByLabelText("Email"), "ece@std.yildiz.edu.tr");
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText("Password"), "Secret123!");
    // Assert
    expect(button).toBeEnabled();
  });

  it("calls login with the typed values and opens the planner", async () => {
    // Arrange
    const user = userEvent.setup();
    login.mockResolvedValue({ id: 1, role: "student" });
    render(<LoginForm />);
    // Act
    await user.type(screen.getByLabelText("Email"), "ece@std.yildiz.edu.tr");
    await user.type(screen.getByLabelText("Password"), "Secret123!");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    // Assert
    expect(login).toHaveBeenCalledWith("ece@std.yildiz.edu.tr", "Secret123!");
    expect(push).toHaveBeenCalledWith("/planner");
  });

  it("empties the form after a successful login, so a later visit does not show the last user", async () => {
    // Arrange – Next.js keeps a visited page alive; after logout the same form is shown again
    const user = userEvent.setup();
    login.mockResolvedValue({ id: 1, role: "student" });
    render(<LoginForm />);
    // Act
    await user.type(screen.getByLabelText("Email"), "ece@std.yildiz.edu.tr");
    await user.type(screen.getByLabelText("Password"), "Secret123!");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    // Assert – no previous email or password, and the button is not stuck on "Logging in…"
    expect(push).toHaveBeenCalledWith("/planner");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Logging in…" })).not.toBeInTheDocument();
  });

  it("sends an advisor to the advisor inbox", async () => {
    const user = userEvent.setup();
    login.mockResolvedValue({ id: 2, role: "advisor" });
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "hoca@yildiz.edu.tr");
    await user.type(screen.getByLabelText("Password"), "Secret123!");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(push).toHaveBeenCalledWith("/advisor");
  });

  it("shows the server's 401 message in an alert and stays on the page", async () => {
    // Arrange
    const user = userEvent.setup();
    login.mockRejectedValue(new ApiError(401, { error: "Incorrect email or password." }));
    render(<LoginForm />);
    // Act
    await user.type(screen.getByLabelText("Email"), "ece@std.yildiz.edu.tr");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
  });

  it("locks the button for the Retry-After time after a 429", async () => {
    // Arrange
    const user = userEvent.setup();
    login.mockRejectedValue(
      new ApiError(429, { error: "Too many failed login attempts. Try again in a minute." }, 30),
    );
    render(<LoginForm />);
    // Act
    await user.type(screen.getByLabelText("Email"), "ece@std.yildiz.edu.tr");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many failed login attempts");
    expect(screen.getByRole("button", { name: /Try again in 30s/ })).toBeDisabled();
  });

  it("links to Forgot password", () => {
    render(<LoginForm />);
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });
});
