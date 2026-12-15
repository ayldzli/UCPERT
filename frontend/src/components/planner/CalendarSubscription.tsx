"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Link2, RefreshCw, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import type { CalendarFeedLink, CalendarFeedStatus } from "@/lib/types";
import Alert from "@/components/Alert";
import Button from "@/components/Button";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import TextField from "@/components/TextField";

function formatDate(iso: string | null, withTime = false): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

const linkClass =
  "border-border bg-card text-ink hover:bg-page inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium";

/**
 * Calendar subscription link for one plan (beyond the SRS). The calendar app refreshes the link by itself, so plan
 * changes show up without exporting again. The link is shown only right after it is made (the server keeps a
 * digest only); afterwards the student can make a new one (the old one stops working) or stop sharing.
 */
export default function CalendarSubscription({ planId }: { planId: number }) {
  const [status, setStatus] = useState<CalendarFeedStatus | null>(null);
  const [link, setLink] = useState<CalendarFeedLink | null>(null);
  const [start, setStart] = useState("");
  const [weeks, setWeeks] = useState("14");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getCalendarFeed(planId)
      .then((s) => active && setStatus(s))
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [planId]);

  async function make() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const made = await api.createCalendarFeed(planId, {
        start: start || undefined,
        weeks: Number(weeks) || undefined,
      });
      setLink(made);
      setStatus(made);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteCalendarFeed(planId);
      setLink(null);
      setStatus({
        exists: false,
        start: null,
        weeks: null,
        created_at: null,
        last_fetched_at: null,
      });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false); // the field stays selectable, so the student can copy it by hand
    }
  }

  const errors = api.fieldErrors(error);

  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* pr-12 keeps the heading clear of the Sheet's close button */}
      <h2 className="pr-12 text-xl">Calendar subscription</h2>
      <p className="text-muted">
        Add this plan to Google Calendar, Apple Calendar or Outlook once; it then updates by itself
        when you change the plan. Google Calendar checks about once a day, Apple Calendar every few
        minutes. Anyone with the link can see this plan’s class times.
      </p>

      {status === null && error == null && <Spinner />}
      {error != null && <ErrorAlert error={error} />}

      {link && (
        <>
          {!link.reachable_by_google && (
            <Alert tone="amber" title="Google Calendar can’t reach this link yet">
              UCPERT is running on this computer, and Google fetches calendar links from its own
              servers. The link works with Google once UCPERT is hosted on the internet; a calendar
              app on this computer can already use it.
            </Alert>
          )}
          <div>
            <label htmlFor="feed-url" className="mb-1.5 block text-sm">
              Subscription link
            </label>
            <div className="flex gap-2">
              <input
                id="feed-url"
                readOnly
                value={link.url}
                onFocus={(e) => e.currentTarget.select()}
                className="border-border bg-page text-ink min-h-11 w-full min-w-0 rounded-xl border px-3 text-base md:text-sm"
              />
              <Button
                variant="secondary"
                onClick={() => copy(link.url)}
                icon={
                  copied ? (
                    <Check aria-hidden="true" className="size-4" />
                  ) : (
                    <Copy aria-hidden="true" className="size-4" />
                  )
                }
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="text-muted mt-1.5">
              Shown only now – copy it before closing. You can always make a new one.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {link.reachable_by_google && (
              <a
                href={link.google_url}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                Add to Google Calendar
              </a>
            )}
            <a href={link.webcal_url} className={linkClass}>
              <Link2 aria-hidden="true" className="size-4" />
              Open in Apple Calendar or Outlook
            </a>
          </div>
        </>
      )}

      {status?.exists && !link && (
        <p className="text-ink">
          This plan has a subscription link, made {formatDate(status.created_at)} (classes from{" "}
          {formatDate(status.start)}, {status.weeks} weeks). Last read by a calendar app:{" "}
          {formatDate(status.last_fetched_at, true)}.
        </p>
      )}

      {status?.exists && (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={make}
            icon={<RefreshCw aria-hidden="true" className="size-4" />}
          >
            Make a new link
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={stop}
            icon={<Trash2 aria-hidden="true" className="size-4" />}
          >
            Stop sharing
          </Button>
          <p className="text-muted basis-full">
            A new link replaces this one: calendars using the old link stop updating.
          </p>
        </div>
      )}

      {status && !status.exists && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              id="feed-start"
              type="date"
              label="First day of classes"
              optional
              hint="Empty = next Monday"
              value={start}
              error={errors.start}
              onChange={(e) => setStart(e.target.value)}
            />
            <TextField
              id="feed-weeks"
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              label="Weeks"
              value={weeks}
              error={errors.weeks}
              onChange={(e) => setWeeks(e.target.value)}
            />
          </div>
          <div>
            <Button disabled={busy} onClick={make}>
              {busy ? "Making the link…" : "Make subscription link"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
