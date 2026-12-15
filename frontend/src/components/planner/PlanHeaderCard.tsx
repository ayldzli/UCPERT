"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarPlus,
  ChevronDown,
  CloudCheck,
  Download,
  Ellipsis,
  Loader2,
  Pencil,
  Printer,
  Trash2,
} from "lucide-react";
import Badge from "@/components/Badge";
import Button from "@/components/Button";
import Card from "@/components/Card";
import type { PlanStatus, PlanSummary } from "@/lib/types";

const STATUS_LABEL: Record<PlanStatus, string> = {
  empty: "Draft plan",
  valid_draft: "Draft plan",
  has_conflicts: "Has conflicts",
  shared: "Shared",
  reviewed: "Reviewed",
};

const STATUS_STYLE: Partial<Record<PlanStatus, string>> = {
  has_conflicts: "border-conflict-border bg-conflict-bg text-conflict",
  reviewed: "border-success-border bg-success-bg text-success",
  shared: "border-primary/30 bg-primary-soft text-primary",
};

export const NEW_PLAN = "new";

interface PlanHeaderCardProps {
  plans: PlanSummary[];
  planId: number;
  status: PlanStatus;
  saving: boolean;
  advisorComment: string | null;
  onSelectPlan: (planId: number | typeof NEW_PLAN) => void;
  /** "Review plan" (share with an advisor) – Frontend B Step 29; the button is hidden until it exists. */
  onReview?: () => void;
  /** Downloads the plan as a calendar (.ics) file. Without it the Export menu only offers printing. */
  onDownloadCalendar?: () => void;
  /** "Plan options" menu (beyond the SRS); the menu is hidden without both. */
  onRename?: () => void;
  onDelete?: () => void;
}

/** "Build your semester": status badge, save state, semester (plan) picker, Export plan. */
export default function PlanHeaderCard({
  plans,
  planId,
  status,
  saving,
  advisorComment,
  onSelectPlan,
  onReview,
  onDownloadCalendar,
  onRename,
  onDelete,
}: PlanHeaderCardProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);

  // Close the Plan options menu on Escape or a tap outside it.
  useEffect(() => {
    if (!optionsOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOptionsOpen(false);
    const onPointer = (e: PointerEvent) => {
      if (!optionsRef.current?.contains(e.target as Node)) setOptionsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [optionsOpen]);

  // Close the Export menu on Escape or a tap outside it.
  useEffect(() => {
    if (!exportOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExportOpen(false);
    const onPointer = (e: PointerEvent) => {
      if (!exportRef.current?.contains(e.target as Node)) setExportOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [exportOpen]);

  const menuItem =
    "hover:bg-page text-ink flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm";

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-ink text-3xl">Build your semester</h1>
        <Badge className={STATUS_STYLE[status] ?? ""}>{STATUS_LABEL[status]}</Badge>
      </div>
      <p className="text-muted text-lg">
        A little planning. A better week. Add courses and find your balance.
      </p>
      <p className="text-muted flex items-center gap-2 text-sm" role="status" aria-live="polite">
        {saving ? (
          <>
            <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Saving…
          </>
        ) : (
          <>
            <CloudCheck aria-hidden="true" className="size-4" /> All changes saved
          </>
        )}
      </p>
      {status === "reviewed" && advisorComment && (
        <div className="border-success-border bg-success-bg rounded-2xl border p-4 text-sm">
          <p className="text-success font-medium">Your advisor’s comment</p>
          <p className="text-ink mt-1 whitespace-pre-line">{advisorComment}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-3 print:hidden">
        <label className="sr-only" htmlFor="plan-picker">
          Semester plan
        </label>
        <select
          id="plan-picker"
          value={planId}
          onChange={(e) =>
            onSelectPlan(e.target.value === NEW_PLAN ? NEW_PLAN : Number(e.target.value))
          }
          className="border-border bg-card text-ink min-h-11 rounded-xl border px-4 text-sm font-medium"
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.semester}
            </option>
          ))}
          <option value={NEW_PLAN}>New plan…</option>
        </select>
        {onRename && onDelete && (
          <div ref={optionsRef} className="relative">
            <button
              type="button"
              aria-label="Plan options"
              aria-haspopup="menu"
              aria-expanded={optionsOpen}
              onClick={() => setOptionsOpen((open) => !open)}
              className="border-border bg-card text-ink hover:bg-page flex size-11 items-center justify-center rounded-xl border"
            >
              <Ellipsis aria-hidden="true" className="size-5" />
            </button>
            {optionsOpen && (
              <div
                role="menu"
                aria-label="Plan options"
                className="border-border bg-card absolute left-0 z-10 mt-2 w-48 rounded-xl border p-1 shadow-sm"
              >
                <button
                  type="button"
                  role="menuitem"
                  className={menuItem}
                  onClick={() => {
                    setOptionsOpen(false);
                    onRename();
                  }}
                >
                  <Pencil aria-hidden="true" className="text-muted size-4" />
                  Rename plan
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`${menuItem} text-conflict`}
                  onClick={() => {
                    setOptionsOpen(false);
                    onDelete();
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  Delete plan
                </button>
              </div>
            )}
          </div>
        )}
        <div ref={exportRef} className="relative">
          <Button
            variant="secondary"
            icon={<Download aria-hidden="true" className="size-4" />}
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((open) => !open)}
          >
            Export plan
            <ChevronDown aria-hidden="true" className="text-muted size-4" />
          </Button>
          {exportOpen && (
            <div
              role="menu"
              aria-label="Export plan"
              className="border-border bg-card absolute left-0 z-10 mt-2 w-60 rounded-xl border p-1 shadow-sm"
            >
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                onClick={() => {
                  setExportOpen(false);
                  window.print();
                }}
              >
                <Printer aria-hidden="true" className="text-muted size-4" />
                Print or save as PDF
              </button>
              {onDownloadCalendar && (
                <button
                  type="button"
                  role="menuitem"
                  className={menuItem}
                  onClick={() => {
                    setExportOpen(false);
                    onDownloadCalendar();
                  }}
                >
                  <CalendarPlus aria-hidden="true" className="text-muted size-4" />
                  Add to calendar (.ics)
                </button>
              )}
            </div>
          )}
        </div>
        <a
          href="#find-courses"
          className="border-border bg-card text-ink inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium lg:hidden"
        >
          <ArrowDown aria-hidden="true" className="size-4" />
          Find courses
        </a>
        {onReview && (
          <Button icon={<ArrowRight aria-hidden="true" className="size-4" />} onClick={onReview}>
            Review plan
          </Button>
        )}
      </div>
    </Card>
  );
}
