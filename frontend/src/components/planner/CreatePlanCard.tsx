"use client";

import { useState } from "react";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import * as api from "@/lib/api";
import type { Plan } from "@/lib/types";
import { useT } from "@/lib/i18n";

/** "Create your plan" – shown when the student has no plan yet, or chose "New plan…". */
export default function CreatePlanCard({
  onCreated,
  onCancel,
}: {
  onCreated: (plan: Plan) => void;
  onCancel?: () => void;
}) {
  const t = useT();
  const [semester, setSemester] = useState("Fall 2026");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createPlan(semester.trim()));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <h1 className="text-ink text-2xl">{t("Create your plan")}</h1>
          <p className="text-muted mt-1 text-sm">
            {t("One plan per semester. You can make more later.")}
          </p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("Semester")}
          <input
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            required
            maxLength={30}
            className="border-border min-h-11 rounded-xl border px-3 font-normal"
          />
        </label>
        <ErrorAlert error={error} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy || !semester.trim()}>
            {busy ? t("Creating…") : t("Create plan")}
          </Button>
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              {t("Cancel")}
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
