import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AppHeader from "./AppHeader";

const auth = vi.hoisted(() => ({
  value: { user: null as unknown, loading: false, logout: vi.fn() },
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth.value }));
vi.mock("next/navigation", () => ({ usePathname: () => "/upload" }));

const user = (role: string) => ({
  id: 1,
  email: "s@std.yildiz.edu.tr",
  full_name: "Sample Student",
  role,
});

describe("AppHeader logo", () => {
  it("shows the UCPERT name", () => {
    // Arrange / Act
    render(<AppHeader />);
    // Assert
    expect(screen.getByRole("link", { name: /UCPERT/ })).toBeInTheDocument();
    expect(screen.queryByText("YTU")).not.toBeInTheDocument();
  });

  it("is the page's banner landmark", () => {
    render(<AppHeader />);
    expect(screen.getByRole("banner")).toContainElement(
      screen.getByRole("link", { name: /UCPERT/ }),
    );
  });

  it("goes to / when logged out", () => {
    // Arrange
    auth.value = { ...auth.value, user: null };
    // Act
    render(<AppHeader />);
    // Assert
    expect(screen.getByRole("link", { name: /UCPERT/ })).toHaveAttribute("href", "/");
  });

  it.each([
    ["student", "/planner"],
    ["advisor", "/advisor"],
    ["admin", "/admin/catalogs"],
  ])("links a %s straight to %s", (role, href) => {
    // Arrange
    auth.value = { ...auth.value, user: user(role) };
    // Act
    render(<AppHeader />);
    // Assert
    expect(screen.getByRole("link", { name: /UCPERT/ })).toHaveAttribute("href", href);
  });

  it("gives admins their own tab instead of the student tabs", () => {
    auth.value = { ...auth.value, user: user("admin") };
    render(<AppHeader />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Department curricula"]);
  });
});
