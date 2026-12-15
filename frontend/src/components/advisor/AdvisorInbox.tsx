"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Inbox } from "lucide-react";
import * as api from "@/lib/api";
import type { SharedInboxItem } from "@/lib/types";
import Card from "@/components/Card";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import PlanStatusBadge from "@/components/planner/PlanStatusBadge";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** The advisor's inbox (Frontend B Step 29): plans students shared, newest first (GET /shared). */
export default function AdvisorInbox() {
  const [items, setItems] = useState<SharedInboxItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    api
      .sharedWithMe()
      .then((list) => active && setItems(list))
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card>
      <h1 className="text-3xl">Advisor inbox</h1>
      <p className="text-muted mt-1">Plans your students shared with you, newest first.</p>
      <div className="mt-6">
        {error != null && <ErrorAlert error={error} />}
        {items === null && error == null && <Spinner />}
        {items?.length === 0 && (
          <div className="text-muted flex flex-col items-center gap-2 py-8 text-center">
            <Inbox aria-hidden="true" className="size-8" />
            <p>No plans shared with you yet.</p>
          </div>
        )}
        {items && items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.share_token}>
                <Link
                  href={`/advisor/${encodeURIComponent(item.share_token)}`}
                  className="border-border hover:bg-page focus-visible:outline-primary flex min-h-11 items-center gap-3 rounded-2xl border p-4 focus-visible:outline-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-ink font-medium">
                      {item.student.name}
                      {item.student.student_number && (
                        <span className="text-muted font-normal">
                          {" "}
                          · {item.student.student_number}
                        </span>
                      )}
                    </p>
                    <p className="text-muted text-sm">
                      {item.semester} · shared {formatDate(item.shared_at)}
                    </p>
                  </div>
                  <PlanStatusBadge status={item.status} />
                  <ChevronRight aria-hidden="true" className="text-muted size-5 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
