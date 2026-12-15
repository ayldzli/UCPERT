import type { ButtonHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

/** The "Fall 2026 ⌄" / "All subjects ⌄" style pill. */
export default function PillButton({
  className = "",
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`border-border bg-card text-ink hover:bg-page aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium ${className}`}
      {...props}
    >
      <ChevronDown aria-hidden="true" className="text-muted size-4" />
      {children}
    </button>
  );
}
