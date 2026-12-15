import Link from "next/link";

interface EmptyStateProps {
  title: string;
  text?: string;
  action?: { href: string; label: string };
}

export default function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
      <p className="text-lg">{title}</p>
      {text && <p className="text-muted mt-2 text-sm">{text}</p>}
      {action && (
        <Link
          href={action.href}
          className="bg-primary hover:bg-primary-hover text-on-primary mt-4 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-medium"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
