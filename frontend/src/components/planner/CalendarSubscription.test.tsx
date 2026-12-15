import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import CalendarSubscription from "./CalendarSubscription";
import type { CalendarFeedLink, CalendarFeedStatus } from "@/lib/types";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getCalendarFeed: vi.fn(),
  createCalendarFeed: vi.fn(),
  deleteCalendarFeed: vi.fn(),
}));

const NONE: CalendarFeedStatus = {
  exists: false,
  start: null,
  weeks: null,
  created_at: null,
  last_fetched_at: null,
};
const EXISTS: CalendarFeedStatus = {
  exists: true,
  start: "2027-02-15",
  weeks: 14,
  created_at: "2026-12-15T17:30:00Z",
  last_fetched_at: null,
};
const link = (over: Partial<CalendarFeedLink> = {}): CalendarFeedLink => ({
  ...EXISTS,
  url: "https://api.ucpert.example.org/calendar/tok123.ics",
  webcal_url: "webcal://api.ucpert.example.org/calendar/tok123.ics",
  google_url:
    "https://www.google.com/calendar/render?cid=webcal://api.ucpert.example.org/calendar/tok123.ics",
  reachable_by_google: true,
  ...over,
});

beforeEach(() => {
  vi.mocked(api.getCalendarFeed).mockReset().mockResolvedValue(NONE);
  vi.mocked(api.createCalendarFeed).mockReset();
  vi.mocked(api.deleteCalendarFeed).mockReset();
});

describe("CalendarSubscription", () => {
  it("makes a link with the chosen start and weeks and shows every way to use it", async () => {
    // Arrange
    vi.mocked(api.createCalendarFeed).mockResolvedValue(link());
    const user = userEvent.setup();
    render(<CalendarSubscription planId={7} />);
    // Act
    await user.type(await screen.findByLabelText(/First day of classes/), "2027-02-15");
    await user.clear(screen.getByLabelText("Weeks"));
    await user.type(screen.getByLabelText("Weeks"), "12");
    await user.click(screen.getByRole("button", { name: "Make subscription link" }));
    // Assert
    expect(api.createCalendarFeed).toHaveBeenCalledWith(7, { start: "2027-02-15", weeks: 12 });
    expect(await screen.findByLabelText("Subscription link")).toHaveValue(
      "https://api.ucpert.example.org/calendar/tok123.ics",
    );
    expect(screen.getByRole("link", { name: "Add to Google Calendar" })).toHaveAttribute(
      "href",
      link().google_url,
    );
    expect(screen.getByRole("link", { name: "Open in Apple Calendar or Outlook" })).toHaveAttribute(
      "href",
      link().webcal_url,
    );
    expect(screen.queryByText(/can’t reach this link yet/)).not.toBeInTheDocument();
  });

  it("explains that Google cannot reach a localhost link", async () => {
    vi.mocked(api.createCalendarFeed).mockResolvedValue(
      link({ url: "http://localhost:8000/calendar/t.ics", reachable_by_google: false }),
    );
    const user = userEvent.setup();
    render(<CalendarSubscription planId={7} />);
    await user.click(await screen.findByRole("button", { name: "Make subscription link" }));
    expect(
      await screen.findByText("Google Calendar can’t reach this link yet"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add to Google Calendar" })).not.toBeInTheDocument();
  });

  it("copies the link", async () => {
    vi.mocked(api.createCalendarFeed).mockResolvedValue(link());
    const user = userEvent.setup();
    render(<CalendarSubscription planId={7} />);
    await user.click(await screen.findByRole("button", { name: "Make subscription link" }));
    await user.click(await screen.findByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe(link().url);
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("for an existing link offers a new link or stopping, without showing the old one", async () => {
    vi.mocked(api.getCalendarFeed).mockResolvedValue(EXISTS);
    vi.mocked(api.deleteCalendarFeed).mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CalendarSubscription planId={7} />);
    expect(await screen.findByText(/This plan has a subscription link/)).toHaveTextContent(
      "Last read by a calendar app: never",
    );
    expect(screen.queryByLabelText("Subscription link")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop sharing" }));
    expect(api.deleteCalendarFeed).toHaveBeenCalledWith(7);
    expect(
      await screen.findByRole("button", { name: "Make subscription link" }),
    ).toBeInTheDocument();
  });

  it("making a new link shows the new one", async () => {
    vi.mocked(api.getCalendarFeed).mockResolvedValue(EXISTS);
    vi.mocked(api.createCalendarFeed).mockResolvedValue(
      link({ url: "https://x.org/calendar/new.ics" }),
    );
    const user = userEvent.setup();
    render(<CalendarSubscription planId={7} />);
    await user.click(await screen.findByRole("button", { name: "Make a new link" }));
    expect(await screen.findByLabelText("Subscription link")).toHaveValue(
      "https://x.org/calendar/new.ics",
    );
  });

  it("shows field errors from the server", async () => {
    vi.mocked(api.createCalendarFeed).mockRejectedValue(
      new ApiError(400, {
        error: "Some fields are missing or invalid.",
        details: [{ field: "weeks", message: "Input should be less than or equal to 30" }],
      }),
    );
    const user = userEvent.setup();
    render(<CalendarSubscription planId={7} />);
    await user.click(await screen.findByRole("button", { name: "Make subscription link" }));
    expect(await screen.findByText("Some fields are missing or invalid.")).toBeInTheDocument();
    expect(screen.getByLabelText("Weeks")).toHaveAttribute("aria-invalid", "true");
  });
});
