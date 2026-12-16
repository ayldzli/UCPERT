"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/**
 * Small modal dialog: bottom sheet on phones, centred on larger screens. Focus moves to the first field (or button),
 * Tab stays inside, Escape and a tap on the backdrop close it, and focus returns to where it was.
 */
export default function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = `dialog-${title.replace(/\W+/g, "-").toLowerCase()}`;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href]",
        ) ?? [],
      );
    (
      ref.current?.querySelector<HTMLElement>("input, select, textarea") ?? focusables()[0]
    )?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab") {
        const items = focusables();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="bg-ink/40 fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center print:hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="rounded-card bg-card max-h-full w-full max-w-md overflow-y-auto p-6"
      >
        <h2 id={titleId} className="text-2xl">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
