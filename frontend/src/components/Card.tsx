import type { HTMLAttributes } from "react";

export default function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-card border-border bg-card border p-4 md:p-(--spacing-card) ${className}`}
      {...props}
    />
  );
}
