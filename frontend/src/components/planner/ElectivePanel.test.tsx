import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ElectivePanel from "./ElectivePanel";
import * as api from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getElectives: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api.getElectives).mockReset();
});

describe("ElectivePanel", () => {
  it("shows ranked suggestions and adds the first fitting section", async () => {
    vi.mocked(api.getElectives).mockResolvedValue({
      available: true,
      suggestions: [
        {
          code: "CS318",
          title: "Logic Programming",
          category: "ai",
          credits: 3,
          score: 6,
          reasons: ["Matches your interest in ai.", "Fits your current timetable."],
          fitting_sections: ["01"],
          fitting_section_ids: [10],
        },
      ],
      categories: ["ai", "arts", "social", "software"],
    });
    const onAdd = vi.fn();
    const user = userEvent.setup();
    render(<ElectivePanel planId={1} busy={false} onAdd={onAdd} />);

    await user.click(await screen.findByRole("button", { name: "AI" }));
    expect(api.getElectives).toHaveBeenLastCalledWith({
      planId: 1,
      interests: ["ai"],
      limit: 5,
    });
    await user.click(await screen.findByRole("button", { name: "Add elective CS 318 section 01" }));
    expect(onAdd).toHaveBeenCalledWith(10);
    expect(screen.getByText("1. AI")).toBeInTheDocument(); // category shown like the chips, not "ai"
  });

  it("builds the interest buttons from the curriculum's own categories", async () => {
    // Arrange – a department curriculum whose electives are grouped differently from the sample data
    vi.mocked(api.getElectives).mockResolvedValue({
      available: true,
      suggestions: [],
      categories: ["Mesleki Seçmeli", "Sosyal Seçmeli"],
    });
    const user = userEvent.setup();
    render(<ElectivePanel planId={1} busy={false} onAdd={vi.fn()} />);
    // Act
    await user.click(await screen.findByRole("button", { name: "Mesleki Seçmeli" }));
    // Assert – those groups are the filters, and no fixed "AI" button appears
    expect(screen.getByRole("button", { name: "Sosyal Seçmeli" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "AI" })).not.toBeInTheDocument();
    expect(api.getElectives).toHaveBeenLastCalledWith({
      planId: 1,
      interests: ["Mesleki Seçmeli"],
      limit: 5,
    });
  });

  it("shows no interest buttons when the curriculum has no categories", async () => {
    vi.mocked(api.getElectives).mockResolvedValue({
      available: true,
      suggestions: [],
      categories: [],
    });
    render(<ElectivePanel planId={1} busy={false} onAdd={vi.fn()} />);
    expect(
      await screen.findByText("No electives currently fit your prerequisites and timetable."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Elective interests" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Elective interests")).not.toBeInTheDocument();
  });

  it("shows unavailable and empty states", async () => {
    vi.mocked(api.getElectives)
      .mockResolvedValueOnce({
        available: false,
        suggestions: [],
        message: "No elective courses are defined in your curriculum.",
      })
      .mockResolvedValueOnce({
        available: true,
        suggestions: [],
      });
    const { rerender } = render(
      <ElectivePanel planId={1} busy={false} refreshKey="first" onAdd={vi.fn()} />,
    );
    expect(
      await screen.findByText("No elective courses are defined in your curriculum."),
    ).toBeInTheDocument();

    rerender(<ElectivePanel planId={1} busy={false} refreshKey="second" onAdd={vi.fn()} />);
    expect(
      await screen.findByText("No electives currently fit your prerequisites and timetable."),
    ).toBeInTheDocument();
  });

  it("shows when a suggestion has no fitting section", async () => {
    vi.mocked(api.getElectives).mockResolvedValue({
      available: true,
      suggestions: [
        {
          code: "ART105",
          title: "Visual Thinking",
          category: "arts",
          credits: 3,
          score: 2,
          reasons: ["Matches your interest in arts."],
          fitting_sections: [],
          fitting_section_ids: [],
        },
      ],
    });
    render(<ElectivePanel planId={1} busy={false} onAdd={vi.fn()} />);
    expect(await screen.findByText("No fitting section is available.")).toBeInTheDocument();
  });
});
