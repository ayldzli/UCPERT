"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import * as api from "@/lib/api";
import type { ElectiveResponse } from "@/lib/types";
import { courseCode } from "@/lib/format";

/** "ai" → "AI", "social" → "Social". */
function categoryLabel(category: string | null | undefined): string {
  if (!category) return "Elective";
  return category === "ai" ? "AI" : category[0].toUpperCase() + category.slice(1);
}

interface ElectivePanelProps {
  planId: number;
  busy: boolean;
  refreshKey?: number | string;
  onAdd: (sectionId: number) => void;
}

/** "Electives": interest filters and rule-based suggestions that fit the current plan. */
export default function ElectivePanel({ planId, busy, refreshKey, onAdd }: ElectivePanelProps) {
  const [interests, setInterests] = useState<string[]>([]);
  const [result, setResult] = useState<ElectiveResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Interest filters come from the curriculum itself (its elective categories), not from a fixed list
  const categories = result?.categories ?? [];

  useEffect(() => {
    let cancelled = false;
    api
      .getElectives({ planId, interests, limit: 5 })
      .then((response) => {
        if (!cancelled) {
          setError(null);
          setResult(response);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [planId, interests, refreshKey]);

  function toggleInterest(interest: string) {
    setInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  }

  return (
    <Card className="flex flex-col gap-4 print:hidden">
      <h2 className="text-ink text-xl">Elective suggestions</h2>
      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Elective interests">
          {categories.map((interest) => (
            <button
              key={interest}
              type="button"
              aria-pressed={interests.includes(interest)}
              onClick={() => toggleInterest(interest)}
              className="border-border bg-card text-ink aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary min-h-11 rounded-full border px-4 text-sm font-medium"
            >
              {categoryLabel(interest)}
            </button>
          ))}
        </div>
      )}

      <ErrorAlert error={error} />
      {!result && !error && <Spinner label="Finding electives…" />}

      {result && !result.available && (
        <p className="text-muted text-sm">
          {result.message ?? "No electives are available for this plan."}
        </p>
      )}

      {result?.available && result.suggestions.length === 0 && (
        <p className="text-muted text-sm">
          No electives currently fit your prerequisites and timetable.
        </p>
      )}

      {result?.available && result.suggestions.length > 0 && (
        <ol className="flex flex-col gap-3">
          {result.suggestions.map((suggestion, index) => {
            const sectionId = suggestion.fitting_section_ids[0];
            return (
              <li
                key={suggestion.code}
                className="border-border flex flex-col gap-3 rounded-2xl border p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-muted text-xs font-semibold">
                      {index + 1}. {categoryLabel(suggestion.category)}
                    </p>
                    <p className="text-ink mt-1 font-semibold">
                      {courseCode(suggestion.code)} · {suggestion.title}
                    </p>
                  </div>
                  {suggestion.credits != null && (
                    <p className="text-muted shrink-0 text-sm">{suggestion.credits} credits</p>
                  )}
                </div>
                <ul className="text-muted list-disc pl-5 text-sm">
                  {suggestion.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                {suggestion.fitting_sections.length > 0 && (
                  <p className="text-muted text-sm">
                    Fits section {suggestion.fitting_sections.join(", ")}
                  </p>
                )}
                {sectionId != null ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAdd(sectionId)}
                    aria-label={`Add elective ${courseCode(suggestion.code)} section ${suggestion.fitting_sections[0] ?? ""}`}
                    className="text-primary inline-flex min-h-11 items-center gap-1 self-start font-medium hover:underline disabled:opacity-50"
                  >
                    <Plus aria-hidden="true" className="size-5" />
                    Add
                  </button>
                ) : (
                  <p className="text-muted text-sm">No fitting section is available.</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
