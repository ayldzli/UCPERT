import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import DepartmentPicker from "./DepartmentPicker";
import type { Catalog } from "@/lib/types";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  listCatalogs: vi.fn(),
  selectCatalog: vi.fn(),
}));

const catalog = (over: Partial<Catalog>): Catalog => ({
  id: 1,
  university: "Yıldız Teknik Üniversitesi",
  department: "Bilgisayar Mühendisliği",
  term: "2026-2027 Bahar",
  program: "Bilgisayar Mühendisliği Lisans Programı",
  course_count: 240,
  source: "bologna.yildiz.edu.tr – times made up",
  updated_at: "2026-12-15T15:20:00Z",
  ...over,
});

const CATALOGS = [
  catalog({}),
  catalog({ id: 2, term: "2026-2027 Güz", course_count: 230 }),
  catalog({ id: 3, department: "Matematik", course_count: 80, source: null }),
  catalog({
    id: 4,
    university: "UCPERT Sample University",
    department: "Computer Engineering",
    term: "2026-2027 Spring",
    course_count: 12,
  }),
];

beforeEach(() => {
  vi.mocked(api.listCatalogs).mockReset().mockResolvedValue(CATALOGS);
  vi.mocked(api.selectCatalog).mockReset();
});

describe("DepartmentPicker", () => {
  it("preselects the first university, department and newest term and shows the source", async () => {
    // Arrange / Act
    render(<DepartmentPicker />);
    // Assert
    expect(await screen.findByLabelText("University")).toHaveValue("Yıldız Teknik Üniversitesi");
    expect(screen.getByLabelText("Department")).toHaveValue("Bilgisayar Mühendisliği");
    expect(screen.getByLabelText("Term")).toHaveValue("1");
    expect(screen.getByText(/240 courses/)).toBeInTheDocument();
    expect(screen.getByText("bologna.yildiz.edu.tr – times made up")).toBeInTheDocument();
  });

  it("narrows departments and terms to the chosen university", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<DepartmentPicker />);
    // Act
    await user.selectOptions(
      await screen.findByLabelText("University"),
      "UCPERT Sample University",
    );
    // Assert
    expect(screen.getByLabelText("Department")).toHaveValue("Computer Engineering");
    expect(screen.getByRole("option", { name: "2026-2027 Spring" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Matematik" })).not.toBeInTheDocument();
  });

  it("selects the chosen curriculum and tells the page", async () => {
    // Arrange
    vi.mocked(api.selectCatalog).mockResolvedValue({} as never);
    const onSelected = vi.fn();
    const user = userEvent.setup();
    render(<DepartmentPicker onSelected={onSelected} />);
    await user.selectOptions(await screen.findByLabelText("Term"), "2");
    // Act
    await user.click(screen.getByRole("button", { name: "Use this curriculum" }));
    // Assert
    expect(api.selectCatalog).toHaveBeenCalledWith(2);
    expect(onSelected).toHaveBeenCalledOnce();
    expect(await screen.findByText(/is now your curriculum/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go to the planner/ })).toHaveAttribute(
      "href",
      "/planner",
    );
  });

  it("shows the server's message when selecting fails", async () => {
    // Arrange
    vi.mocked(api.selectCatalog).mockRejectedValue(
      new ApiError(404, { error: "Department curriculum 1 was not found." }),
    );
    const user = userEvent.setup();
    render(<DepartmentPicker />);
    // Act
    await user.click(await screen.findByRole("button", { name: "Use this curriculum" }));
    // Assert
    expect(await screen.findByText("Department curriculum 1 was not found.")).toBeInTheDocument();
  });

  it("renders nothing when no department curriculum is shared yet", async () => {
    // Arrange
    vi.mocked(api.listCatalogs).mockResolvedValue([]);
    // Act
    const { container } = render(<DepartmentPicker />);
    // Assert
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
