import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import { DeletePlanDialog, RenamePlanDialog } from "./PlanDialogs";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  renamePlan: vi.fn(),
  deletePlan: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api.renamePlan).mockReset();
  vi.mocked(api.deletePlan).mockReset();
});

describe("RenamePlanDialog", () => {
  it("renames the plan and closes", async () => {
    vi.mocked(api.renamePlan).mockResolvedValue({
      id: 3,
      semester: "Spring 2027",
      status: "valid_draft",
    });
    const onRenamed = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <RenamePlanDialog planId={3} semester="Fall 2026" onRenamed={onRenamed} onClose={onClose} />,
    );
    const field = screen.getByLabelText("Plan name");
    expect(field).toHaveFocus();
    expect(screen.getByRole("button", { name: "Rename" })).toBeDisabled(); // unchanged name
    await user.clear(field);
    await user.type(field, "  Spring 2027 ");
    await user.click(screen.getByRole("button", { name: "Rename" }));
    expect(api.renamePlan).toHaveBeenCalledWith(3, "Spring 2027");
    expect(onRenamed).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows a taken name under the field", async () => {
    vi.mocked(api.renamePlan).mockImplementation(() =>
      Promise.reject(
        new ApiError(409, {
          error: "You already have a plan called Spring 2027.",
          details: [
            { field: "semester", message: "Choose another name, or open the existing plan." },
          ],
        }),
      ),
    );
    const user = userEvent.setup();
    render(
      <RenamePlanDialog planId={3} semester="Fall 2026" onRenamed={vi.fn()} onClose={vi.fn()} />,
    );
    await user.clear(screen.getByLabelText("Plan name"));
    await user.type(screen.getByLabelText("Plan name"), "Spring 2027");
    await user.click(screen.getByRole("button", { name: "Rename" }));
    expect(
      await screen.findByText("Choose another name, or open the existing plan."),
    ).toBeInTheDocument();
  });

  it("closes with Escape", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <RenamePlanDialog planId={3} semester="Fall 2026" onRenamed={vi.fn()} onClose={onClose} />,
    );
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});

describe("DeletePlanDialog", () => {
  it("says what is deleted and deletes after confirming", async () => {
    vi.mocked(api.deletePlan).mockResolvedValue(undefined);
    const onDeleted = vi.fn();
    const user = userEvent.setup();
    render(
      <DeletePlanDialog planId={3} semester="Fall 2026" onDeleted={onDeleted} onClose={vi.fn()} />,
    );
    expect(screen.getByRole("dialog", { name: "Delete Fall 2026?" })).toHaveTextContent(
      /advisors can no longer open it/,
    );
    await user.click(screen.getByRole("button", { name: "Delete plan" }));
    expect(api.deletePlan).toHaveBeenCalledWith(3);
    expect(onDeleted).toHaveBeenCalledOnce();
  });
});
