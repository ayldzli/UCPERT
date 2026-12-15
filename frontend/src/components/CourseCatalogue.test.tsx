import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import CourseCatalogue from "@/components/CourseCatalogue";
import { cs201, hist120, psy101 } from "@/test/fixtures/courses";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/courses",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  searchCourses: vi.fn(),
}));

const search = vi.mocked(api.searchCourses);

beforeEach(() => {
  replace.mockReset();
  search.mockReset();
  search.mockResolvedValue({ total: 3, items: [cs201, hist120, psy101] });
});

describe("CourseCatalogue", () => {
  it("loads the first 50 courses and shows how many are available", async () => {
    render(<CourseCatalogue />);
    expect(await screen.findByText("3 courses available")).toBeInTheDocument();
    expect(search).toHaveBeenCalledWith({ q: "", electivesOnly: false, limit: 50 });
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("links to the upload page when no curriculum exists (404)", async () => {
    search.mockRejectedValue(
      new ApiError(404, {
        error: "No curriculum uploaded yet. Upload a JSON, PDF or Excel (.xlsx) curriculum first.",
      }),
    );
    render(<CourseCatalogue />);
    expect(await screen.findByText("No curriculum uploaded yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Upload curriculum" })).toHaveAttribute(
      "href",
      "/upload",
    );
  });

  it("searches after a 300 ms pause, mirrors the query in the URL and shows the no-results message", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<CourseCatalogue />);
    await screen.findByText("3 courses available");
    search.mockResolvedValue({
      total: 0,
      items: [],
      message: "No courses match 'astrophysics'.",
    });
    // Act
    await user.type(screen.getByLabelText("Search name or course code"), "astrophysics");
    // Assert
    expect(await screen.findByText("No courses match 'astrophysics'.")).toBeInTheDocument();
    expect(search).toHaveBeenLastCalledWith({ q: "astrophysics", electivesOnly: false, limit: 50 });
    expect(replace).toHaveBeenCalledWith("/courses?q=astrophysics", { scroll: false });
    // only one request for the whole word, not one per keystroke
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("clears the search with the clear button", async () => {
    const user = userEvent.setup();
    render(<CourseCatalogue />);
    await screen.findByText("3 courses available");
    await user.type(screen.getByLabelText("Search name or course code"), "psych");
    await waitFor(() =>
      expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ q: "psych" })),
    );
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByLabelText("Search name or course code")).toHaveValue("");
    await waitFor(() =>
      expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ q: "" })),
    );
    expect(replace).toHaveBeenLastCalledWith("/courses", { scroll: false });
  });

  it("asks the server for electives only", async () => {
    const user = userEvent.setup();
    render(<CourseCatalogue />);
    await screen.findByText("3 courses available");
    await user.click(screen.getByLabelText("Electives only"));
    await waitFor(() =>
      expect(search).toHaveBeenLastCalledWith({ q: "", electivesOnly: true, limit: 50 }),
    );
  });

  it("filters by subject prefix", async () => {
    const user = userEvent.setup();
    render(<CourseCatalogue />);
    await screen.findByText("3 courses available");
    await user.selectOptions(screen.getByLabelText("Subject"), "PSY");
    expect(screen.getByText("1 course available")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Introduction to Psychology" })).toBeInTheDocument();
  });

  it("'Open seats' hides full sections", async () => {
    const user = userEvent.setup();
    render(<CourseCatalogue />);
    await screen.findByText("3 courses available");
    expect(screen.getByText("Full")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open seats" }));
    expect(screen.queryByText("Full")).not.toBeInTheDocument();
    expect(screen.getByText("Section 01 · Dr. Kaya")).toBeInTheDocument();
  });

  it("loads more courses when the server has more than one page", async () => {
    const user = userEvent.setup();
    search.mockResolvedValueOnce({ total: 3, items: [cs201, hist120] });
    render(<CourseCatalogue />);
    expect(await screen.findByText("Showing 2 of 3")).toBeInTheDocument();
    search.mockResolvedValueOnce({ total: 3, items: [psy101] });
    await user.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findAllByRole("article")).toHaveLength(3);
    expect(search).toHaveBeenLastCalledWith({ q: "", electivesOnly: false, limit: 50, offset: 2 });
  });
});
