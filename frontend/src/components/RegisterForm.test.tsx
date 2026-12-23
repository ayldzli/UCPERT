import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import RegisterForm from "@/components/RegisterForm";

const push = vi.fn();
const login = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ login }) }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  register: vi.fn(),
}));

async function fillRequired(user: ReturnType<typeof userEvent.setup>, password = "Secret123!") {
  await user.type(screen.getByLabelText("Full name"), "Ece Yilmaz");
  await user.type(screen.getByLabelText("Email"), "ece@std.yildiz.edu.tr");
  await user.type(screen.getByLabelText("Password"), password);
}

beforeEach(() => {
  push.mockReset();
  login.mockReset();
  vi.mocked(api.register).mockReset();
});

describe("RegisterForm", () => {
  it("shows each field message from a 400 under its own input", async () => {
    // Arrange
    const user = userEvent.setup();
    vi.mocked(api.register).mockRejectedValue(
      new ApiError(400, {
        error: "Registration details are invalid.",
        details: [
          { field: "email", message: "Enter a valid email address." },
          { field: "password", message: "Password must be at least 8 characters." },
        ],
      }),
    );
    render(<RegisterForm />);
    // Act
    await fillRequired(user, "123");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    // Assert
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the 409 'email already exists' error at the top", async () => {
    const user = userEvent.setup();
    vi.mocked(api.register).mockRejectedValue(
      new ApiError(409, { error: "An account with this email already exists." }),
    );
    render(<RegisterForm />);
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with this email already exists.",
    );
  });

  it("registers without empty optional fields, logs in and continues to the upload page", async () => {
    // Arrange
    const user = userEvent.setup();
    vi.mocked(api.register).mockResolvedValue({
      id: 1,
      email: "ece@std.yildiz.edu.tr",
      full_name: "Ece Yilmaz",
      role: "student",
      student_number: null,
      department: null,
    });
    login.mockResolvedValue({ id: 1, role: "student" });
    render(<RegisterForm />);
    // Act
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    // Assert
    expect(api.register).toHaveBeenCalledWith({
      full_name: "Ece Yilmaz",
      email: "ece@std.yildiz.edu.tr",
      password: "Secret123!",
    });
    expect(login).toHaveBeenCalledWith("ece@std.yildiz.edu.tr", "Secret123!");
    expect(push).toHaveBeenCalledWith("/upload");
    // The form is emptied, so a later visit to /register (Next.js keeps the page alive) starts clean
    expect(screen.getByLabelText("Full name")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("sends the optional student number and department when filled", async () => {
    const user = userEvent.setup();
    vi.mocked(api.register).mockResolvedValue({
      id: 1,
      email: "a@std.yildiz.edu.tr",
      full_name: "A",
      role: "student",
      student_number: "21011001",
      department: "Computer Engineering",
    });
    login.mockResolvedValue({ id: 1, role: "student" });
    render(<RegisterForm />);
    await fillRequired(user);
    await user.type(screen.getByLabelText(/Student number/), "21011001");
    await user.type(screen.getByLabelText(/Department/), "Computer Engineering");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(api.register).toHaveBeenCalledWith(
      expect.objectContaining({ student_number: "21011001", department: "Computer Engineering" }),
    );
  });

  it("keeps the button disabled until name, email and password are filled", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    await fillRequired(user);
    expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
  });

  it("tells the user to log in manually when the automatic login fails", async () => {
    const user = userEvent.setup();
    vi.mocked(api.register).mockResolvedValue({
      id: 1,
      email: "a@std.yildiz.edu.tr",
      full_name: "A",
      role: "student",
      student_number: null,
      department: null,
    });
    login.mockRejectedValue(new ApiError(0, { error: "Cannot reach the server." }));
    render(<RegisterForm />);
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Your account was created")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
