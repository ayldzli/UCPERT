import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import UploadForm from "@/components/UploadForm";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  uploadCurriculum: vi.fn(),
}));

const json = () => new File(["{}"], "curriculum.json", { type: "application/json" });

beforeEach(() => {
  vi.mocked(api.uploadCurriculum).mockReset();
});

describe("UploadForm", () => {
  it("keeps Upload disabled until a file is chosen", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<UploadForm />);
    expect(screen.getByRole("button", { name: "Upload" })).toBeDisabled();
    // Act
    await user.upload(screen.getByLabelText(/Choose a curriculum file/), json());
    // Assert
    expect(screen.getByRole("button", { name: "Upload" })).toBeEnabled();
    expect(screen.getByTestId("chosen-file")).toHaveTextContent("curriculum.json");
  });

  it("accepts JSON, PDF and Excel in the file picker", () => {
    render(<UploadForm />);
    expect(screen.getByLabelText(/Choose a curriculum file/)).toHaveAttribute(
      "accept",
      ".json,.pdf,.xlsx",
    );
    expect(screen.getByText(/JSON, PDF or Excel \(\.xlsx\)/)).toBeInTheDocument();
  });

  it("rejects a .txt file immediately with the server's 415 wording", async () => {
    // Arrange (applyAccept: false = the user picked "All files" in the dialog)
    const user = userEvent.setup({ applyAccept: false });
    render(<UploadForm />);
    // Act
    await user.upload(
      screen.getByLabelText(/Choose a curriculum file/),
      new File(["x"], "plan.txt", { type: "text/plain" }),
    );
    // Assert
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Unsupported file type. Please upload a .json, .pdf or .xlsx curriculum file.",
    );
    expect(alert).toHaveTextContent("'plan.txt' is not JSON, PDF or Excel (.xlsx).");
    expect(screen.getByRole("button", { name: "Upload" })).toBeDisabled();
    expect(api.uploadCurriculum).not.toHaveBeenCalled();
  });

  it("shows the success summary and a link to the planner on 201", async () => {
    // Arrange
    const user = userEvent.setup();
    const onUploaded = vi.fn();
    vi.mocked(api.uploadCurriculum).mockResolvedValue({
      upload_id: 3,
      status: "active",
      format: "JSON",
      program: "Computer Engineering (B.Sc.)",
      course_count: 12,
      completed_course_count: 3,
      message: "Curriculum validated and ready to use.",
    });
    render(<UploadForm onUploaded={onUploaded} />);
    // Act
    await user.upload(screen.getByLabelText(/Choose a curriculum file/), json());
    await user.click(screen.getByRole("button", { name: "Upload" }));
    // Assert
    expect(
      await screen.findByText("Curriculum validated – 12 courses (Computer Engineering (B.Sc.))"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to planner" })).toHaveAttribute("href", "/planner");
    expect(onUploaded).toHaveBeenCalledOnce();
  });

  it("lists every details item of a 400 as 'field – message'", async () => {
    // Arrange
    const user = userEvent.setup();
    vi.mocked(api.uploadCurriculum).mockRejectedValue(
      new ApiError(400, {
        error: "The curriculum is missing required data.",
        details: [
          { field: "courses[0].title", message: "Course title is required." },
          {
            field: "courses[2].sections[0].meetings[0].start",
            message: "'25:00' is not a valid HH:MM time.",
          },
          { field: "Row 7, Meetings", message: "Day 'XYZ' is not a valid day." },
        ],
      }),
    );
    render(<UploadForm />);
    // Act
    await user.upload(screen.getByLabelText(/Choose a curriculum file/), json());
    await user.click(screen.getByRole("button", { name: "Upload" }));
    // Assert
    expect(await screen.findByText("The curriculum is missing required data.")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual([
      "courses[0].title – Course title is required.",
      "courses[2].sections[0].meetings[0].start – '25:00' is not a valid HH:MM time.",
      "Row 7, Meetings – Day 'XYZ' is not a valid day.",
    ]);
    expect(
      screen.getByText("A failed upload does not replace your current curriculum."),
    ).toBeInTheDocument();
  });

  it("shows the server's 415 message", async () => {
    const user = userEvent.setup();
    vi.mocked(api.uploadCurriculum).mockRejectedValue(
      new ApiError(415, {
        error: "Unsupported file type. Please upload a .json, .pdf or .xlsx curriculum file.",
      }),
    );
    render(<UploadForm />);
    await user.upload(screen.getByLabelText(/Choose a curriculum file/), json());
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Unsupported file type");
  });
});
