"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import * as api from "@/lib/api";
import { fieldErrors } from "@/lib/api";
import Button from "@/components/Button";
import Dialog from "@/components/Dialog";
import ErrorAlert from "@/components/ErrorAlert";
import TextField from "@/components/TextField";

/** PATCH /plans/{id}: rename the plan (semester name, max 30 characters, unique among your plans). */
export function RenamePlanDialog({
  planId,
  semester,
  onRenamed,
  onClose,
}: {
  planId: number;
  semester: string;
  onRenamed: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(semester);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.renamePlan(planId, name.trim());
      onRenamed();
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const semesterError = fieldErrors(error).semester;
  return (
    <Dialog title="Rename plan" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {error != null && !semesterError && <ErrorAlert error={error} />}
        <TextField
          id="plan-name"
          label="Plan name"
          maxLength={30}
          hint="Usually the semester, e.g. Spring 2027."
          value={name}
          error={semesterError}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !name.trim() || name.trim() === semester}>
            {busy ? "Saving…" : "Rename"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** DELETE /plans/{id}: asks first – courses and share links go too, advisors lose access. */
export function DeletePlanDialog({
  planId,
  semester,
  onDeleted,
  onClose,
}: {
  planId: number;
  semester: string;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.deletePlan(planId);
      onDeleted();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Delete ${semester}?`} onClose={onClose}>
      <p className="text-muted text-sm">
        The plan, its courses and its share links are deleted, and advisors can no longer open it.
        Your curriculum and completed courses stay. This cannot be undone.
      </p>
      {error != null && (
        <div className="mt-4">
          <ErrorAlert error={error} />
        </div>
      )}
      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" disabled={busy} onClick={remove}>
          {busy ? "Deleting…" : "Delete plan"}
        </Button>
      </div>
    </Dialog>
  );
}
