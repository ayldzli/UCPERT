import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import RequireAuth from "@/components/RequireAuth";
import * as api from "@/lib/api";
import { AuthProvider } from "@/lib/auth-context";

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));

const student = {
  id: 1,
  email: "ece@std.yildiz.edu.tr",
  full_name: "Ece Yilmaz",
  role: "student",
  student_number: null,
  department: null,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderProtected(role?: "student" | "advisor") {
  return render(
    <AuthProvider>
      <RequireAuth role={role}>
        <p>protected page</p>
      </RequireAuth>
    </AuthProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

describe("AuthProvider with a stale token", () => {
  it("does not redirect a public page and drops the token", async () => {
    // Arrange
    api.setToken("expired");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: "Authentication required." }, 401)),
    );
    // Act
    render(
      <AuthProvider>
        <p>register form</p>
      </AuthProvider>,
    );
    // Assert
    await waitFor(() => expect(api.getToken()).toBeNull());
    expect(screen.getByText("register form")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("still sends a protected page to /login", async () => {
    api.setToken("expired");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: "Authentication required." }, 401)),
    );
    renderProtected();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("protected page")).toBeNull();
  });
});

describe("RequireAuth", () => {
  it("redirects to /login when logged out", async () => {
    vi.stubGlobal("fetch", vi.fn());
    renderProtected();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("protected page")).toBeNull();
  });

  it("shows the page and sends the bearer token for a valid session", async () => {
    api.setToken("good");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(student));
    vi.stubGlobal("fetch", fetchMock);
    renderProtected();
    expect(await screen.findByText("protected page")).toBeInTheDocument();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: "Bearer good" });
  });

  it("shows a message for the wrong role", async () => {
    api.setToken("good");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(student)));
    renderProtected("advisor");
    expect(await screen.findByText("Not available for your account.")).toBeInTheDocument();
  });

  it("a 401 later in the session clears the user and goes to /login", async () => {
    api.setToken("good");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(student)));
    renderProtected();
    await screen.findByText("protected page");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: "Authentication required." }, 401)),
    );
    await act(async () => {
      await api.me().catch(() => undefined);
    });
    expect(push).toHaveBeenCalledWith("/login");
    await waitFor(() => expect(screen.queryByText("protected page")).toBeNull());
  });
});
