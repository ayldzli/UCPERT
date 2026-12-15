import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home, { SLOW_REDIRECT_MS } from "./page";

const replace = vi.fn();
const auth = vi.hoisted(() => ({ value: { user: null as unknown, loading: true } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth.value }));

beforeEach(() => {
  vi.useFakeTimers();
  replace.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("Home", () => {
  it("sends a logged-in student to the planner", () => {
    // Arrange
    auth.value = { user: { role: "student" }, loading: false };
    // Act
    render(<Home />);
    // Assert
    expect(replace).toHaveBeenCalledWith("/planner");
  });

  it("sends a logged-out visitor to log in", () => {
    // Arrange
    auth.value = { user: null, loading: false };
    // Act
    render(<Home />);
    // Assert
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("offers a Continue link if the redirect is slow", () => {
    // Arrange
    auth.value = { user: { role: "student" }, loading: false };
    render(<Home />);
    expect(screen.queryByRole("link", { name: "Continue" })).not.toBeInTheDocument();
    // Act
    act(() => vi.advanceTimersByTime(SLOW_REDIRECT_MS));
    // Assert
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/planner");
  });

  it("offers the log-in page if the session check hangs", () => {
    // Arrange
    auth.value = { user: null, loading: true };
    render(<Home />);
    // Act
    act(() => vi.advanceTimersByTime(SLOW_REDIRECT_MS));
    // Assert
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Go to log in" })).toHaveAttribute("href", "/login");
  });
});
