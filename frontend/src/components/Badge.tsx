import type { HTMLAttributes } from "react";

/** The small caps "DRAFT PLAN" style badge. */
export default function Badge({ className = "", ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`border-border bg-page text-muted inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold tracking-wide uppercase ${className}`}
      {...props}
    />
  );
}
