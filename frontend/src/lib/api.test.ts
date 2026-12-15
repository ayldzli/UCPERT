import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  calendarFileName,
  getPlanCalendar,
  fieldErrors,
  getToken,
  isOverlapError,
  login,
  me,
  onUnauthorized,
  removeSection,
  searchCourses,
  setToken,
} from "./api";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  onUnauthorized(null);
});

describe("request", () => {
  it("turns a request that times out into a clear error", async () => {
    // Arrange
    fetchMock.mockRejectedValue(new DOMException("signal timed out", "TimeoutError"));
    // Act
    const result = me().catch((e: unknown) => e);
    // Assert
    const error = (await result) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/took too long/);
  });

  it("passes an abort signal so no request waits forever", async () => {
    // Arrange
    fetchMock.mockResolvedValue(jsonResponse({ id: 1 }));
    // Act
    await me();
    // Assert
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("sends the stored bearer token", async () => {
    // Arrange
    setToken("abc123");
    fetchMock.mockResolvedValue(jsonResponse({ id: 1 }));
    // Act
    await me();
    // Assert
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer abc123");
  });

  it("parses {error, details} into an ApiError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: "Invalid.",
          details: [{ field: "email", message: "Enter a valid email address." }],
        },
        400,
      ),
    );
    const error = await login("x", "y").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.message).toBe("Invalid.");
    expect(fieldErrors(error)).toEqual({ email: "Enter a valid email address." });
  });

  it("returns undefined for 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(removeSection(1, 2)).resolves.toBeUndefined();
  });

  it("turns a network failure into a friendly ApiError(0)", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const error = await me().catch((e) => e);
    expect(error.status).toBe(0);
    expect(error.message).toBe("Cannot reach the server. Is the backend running?");
  });

  it("clears the token and calls onUnauthorized on 401", async () => {
    setToken("old");
    const handler = vi.fn();
    onUnauthorized(handler);
    fetchMock.mockResolvedValue(jsonResponse({ error: "Authentication required." }, 401));
    await me().catch(() => undefined);
    expect(getToken()).toBeNull();
    expect(handler).toHaveBeenCalledOnce();
  });

  it("does not trigger onUnauthorized for a wrong password at /auth/login", async () => {
    const handler = vi.fn();
    onUnauthorized(handler);
    fetchMock.mockResolvedValue(jsonResponse({ error: "Incorrect email or password." }, 401));
    await login("a@std.yildiz.edu.tr", "bad").catch(() => undefined);
    expect(handler).not.toHaveBeenCalled();
  });

  it("builds the course search query string", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ total: 0, items: [] }));
    await searchCourses({ q: "cs 20", electivesOnly: true, limit: 50 });
    expect(fetchMock.mock.calls[0][0]).toContain("/courses?q=cs+20&electives_only=true&limit=50");
  });
});

describe("isOverlapError", () => {
  it("is true only for a 409 whose details have a conflicts array", () => {
    const overlap = new ApiError(409, {
      error: "This section overlaps with your plan.",
      details: { conflicts: [], alternatives: [] },
    });
    const duplicate = new ApiError(409, { error: "PSY101-01 is already in your plan." });
    const validation = new ApiError(400, { error: "Bad", details: [{ field: "a", message: "b" }] });
    expect(isOverlapError(overlap)).toBe(true);
    expect(isOverlapError(duplicate)).toBe(false);
    expect(isOverlapError(validation)).toBe(false);
    expect(isOverlapError(new Error("x"))).toBe(false);
  });
});

describe("fieldErrors", () => {
  it("returns an empty object when there are no field details", () => {
    expect(fieldErrors(new ApiError(409, { error: "Email taken." }))).toEqual({});
  });
});

describe("silent 401 on the who-am-I check", () => {
  it("clears the stale token but does not call onUnauthorized when silent", async () => {
    // Arrange
    setToken("stale");
    const handler = vi.fn();
    onUnauthorized(handler);
    fetchMock.mockResolvedValue(jsonResponse({ error: "Authentication required." }, 401));
    // Act
    await me({ silent: true }).catch(() => undefined);
    // Assert
    expect(getToken()).toBeNull();
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("plan calendar", () => {
  it("downloads the .ics file as a Blob with the token", async () => {
    // Arrange
    setToken("abc123");
    fetchMock.mockResolvedValue(
      new Response("BEGIN:VCALENDAR", {
        status: 200,
        headers: { "Content-Type": "text/calendar" },
      }),
    );
    // Act
    const file = await getPlanCalendar(7);
    // Assert
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/plans\/7\/calendar\.ics$/);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer abc123");
    expect(await file.text()).toBe("BEGIN:VCALENDAR");
  });

  it.each([
    ["Fall 2026", "ucpert-fall-2026.ics"],
    ["  Güz / 2026 ", "ucpert-g-z-2026.ics"],
    ["!!!", "ucpert-plan.ics"],
  ])("names the file for %j as %s", (semester, name) => {
    expect(calendarFileName(semester)).toBe(name);
  });
});
