"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { ApiError, searchCourses } from "@/lib/api";
import type { Course } from "@/lib/types";
import Button from "@/components/Button";
import Card from "@/components/Card";
import CourseCard from "@/components/CourseCard";
import EmptyState from "@/components/EmptyState";
import ErrorAlert from "@/components/ErrorAlert";
import PillButton from "@/components/PillButton";
import Spinner from "@/components/Spinner";
import { useT } from "@/lib/i18n";

const PAGE_SIZE = 50;
const DEBOUNCE_MS = 300;

interface Loaded {
  /** Which search (q + electives) this result belongs to, so stale answers are ignored. */
  key: string;
  items: Course[];
  total: number;
  message?: string;
  error?: unknown;
}

/** "CS201" → "CS": the subject prefix used by the "All subjects" filter. */
function subjectOf(code: string): string {
  return /^[A-Za-z]+/.exec(code)?.[0].toUpperCase() ?? code;
}

export default function CourseCatalogue() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [input, setInput] = useState(() => searchParams.get("q") ?? "");
  const [q, setQ] = useState(() => (searchParams.get("q") ?? "").trim()); // debounced value
  const [electivesOnly, setElectivesOnly] = useState(false);
  const [subject, setSubject] = useState("");
  const [openSeatsOnly, setOpenSeatsOnly] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<unknown>(null);

  const key = `${q}|${electivesOnly}`;

  // Debounce the search box (300 ms) and mirror it in the URL as ?q=.
  useEffect(() => {
    const trimmed = input.trim();
    if (trimmed === q) return;
    const timer = setTimeout(() => {
      setQ(trimmed);
      router.replace(trimmed ? `${pathname}?q=${encodeURIComponent(trimmed)}` : pathname, {
        scroll: false,
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input, q, pathname, router]);

  // Load the first page whenever the server-side search changes.
  useEffect(() => {
    let active = true;
    searchCourses({ q, electivesOnly, limit: PAGE_SIZE })
      .then((data) => {
        if (active) setLoaded({ key, items: data.items, total: data.total, message: data.message });
      })
      .catch((error) => {
        if (active) setLoaded({ key, items: [], total: 0, error });
      });
    return () => {
      active = false;
    };
  }, [q, electivesOnly, key]);

  const loading = loaded?.key !== key;
  const items = useMemo(() => (loaded?.key === key ? loaded.items : []), [loaded, key]);

  const subjects = useMemo(() => [...new Set(items.map((c) => subjectOf(c.code)))].sort(), [items]);
  const activeSubject = subjects.includes(subject) ? subject : "";

  // Client-side filters: subject prefix and "open seats" (hide sections with 0 seats; unknown
  // seats count as open; a course whose sections are all full disappears).
  const visible = useMemo(() => {
    return items
      .filter((c) => !activeSubject || subjectOf(c.code) === activeSubject)
      .flatMap((c) => {
        if (!openSeatsOnly) return [c];
        const open = c.sections.filter((s) => s.available_seats !== 0);
        return c.sections.length > 0 && open.length === 0 ? [] : [{ ...c, sections: open }];
      });
  }, [items, activeSubject, openSeatsOnly]);

  const clientFiltered = activeSubject !== "" || openSeatsOnly;
  const count = clientFiltered ? visible.length : (loaded?.total ?? 0);
  const notUploaded = loaded?.error instanceof ApiError && loaded.error.status === 404;

  async function loadMore() {
    if (!loaded || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const data = await searchCourses({
        q,
        electivesOnly,
        limit: PAGE_SIZE,
        offset: loaded.items.length,
      });
      setLoaded((prev) =>
        prev && prev.key === key
          ? { ...prev, items: [...prev.items, ...data.items], total: data.total }
          : prev,
      );
    } catch (err) {
      setLoadMoreError(err);
    } finally {
      setLoadingMore(false);
    }
  }

  function clearSearch() {
    setInput("");
    setQ("");
    router.replace(pathname, { scroll: false });
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl">{t("Find courses")}</h1>
        <SlidersHorizontal aria-hidden="true" className="text-muted size-5" />
      </div>

      <div className="relative">
        <label htmlFor="course-search" className="sr-only">
          {t("Search name or course code")}
        </label>
        <Search
          aria-hidden="true"
          className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <input
          id="course-search"
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("Search name or course code")}
          autoComplete="off"
          className="border-border bg-page text-ink placeholder:text-muted focus-visible:outline-primary min-h-11 w-full rounded-xl border pr-11 pl-10 text-base focus-visible:outline-2 focus-visible:outline-offset-1 md:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {input !== "" && (
          <button
            type="button"
            aria-label={t("Clear search")}
            onClick={clearSearch}
            className="text-muted hover:text-ink absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <label htmlFor="subject-filter" className="sr-only">
            {t("Subject")}
          </label>
          <select
            id="subject-filter"
            value={activeSubject}
            onChange={(e) => setSubject(e.target.value)}
            className="border-border bg-card text-ink hover:bg-page min-h-11 appearance-none rounded-xl border pr-9 pl-4 text-sm"
          >
            <option value="">{t("All subjects")}</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="text-muted pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
          />
        </div>
        <PillButton aria-pressed={openSeatsOnly} onClick={() => setOpenSeatsOnly((v) => !v)}>
          {t("Open seats")}
        </PillButton>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={electivesOnly}
            onChange={(e) => setElectivesOnly(e.target.checked)}
            className="accent-primary size-4"
          />
          {t("Electives only")}
        </label>
      </div>

      {loading && <Spinner />}

      {!loading && notUploaded && (
        <EmptyState
          title={t("No curriculum uploaded yet")}
          text={t("Upload a JSON, PDF or Excel (.xlsx) curriculum first.")}
          action={{ href: "/upload", label: t("Upload curriculum") }}
        />
      )}
      {!loading && loaded?.error != null && !notUploaded && <ErrorAlert error={loaded.error} />}

      {!loading && loaded && loaded.error == null && (
        <>
          <p className="text-muted text-sm" aria-live="polite">
            {t(count === 1 ? "{n} course available" : "{n} courses available", { n: count })}
          </p>

          {loaded.total === 0 && <EmptyState title={loaded.message ?? t("No courses found.")} />}
          {loaded.total > 0 && visible.length === 0 && (
            <EmptyState title={t("No courses match your filters.")} />
          )}

          {visible.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {visible.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}

          {loadMoreError != null && <ErrorAlert error={loadMoreError} />}
          {items.length < loaded.total && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-muted text-sm">
                {t("Showing {n} of {total}", { n: items.length, total: loaded.total })}
              </p>
              <Button variant="secondary" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? t("Loading…") : t("Show more")}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
