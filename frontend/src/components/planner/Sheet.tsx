"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Bottom sheet on phones, centred dialog on `lg`. Modal: focus moves in, Tab stays inside, Esc closes,
 * and focus returns to where it was.
 */
export default function Sheet({ title, onClose, children }: SheetProps) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    focusables()[0]?.focus();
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
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center print:hidden">
      <div aria-hidden="true" className="bg-ink/40 absolute inset-0" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-card relative max-h-[85vh] w-full overflow-y-auto rounded-t-3xl p-5 shadow-xl lg:max-w-lg lg:rounded-3xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close")}
          className="text-muted hover:bg-page absolute top-3 right-3 flex size-11 items-center justify-center rounded-full"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        {children}
      </div>
    </div>
  );
}
