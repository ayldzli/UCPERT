import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type AlertTone = "red" | "amber" | "green";

const tones: Record<AlertTone, { box: string; icon: ReactNode }> = {
  red: {
    box: "border-conflict-border bg-conflict-bg text-conflict",
    icon: <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />,
  },
  amber: {
    box: "border-warning-border bg-warning-bg text-warning",
    icon: <Info aria-hidden="true" className="size-5 shrink-0" />,
  },
  green: {
    box: "border-success-border bg-success-bg text-success",
    icon: <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />,
  },
};

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
}

/** Icon + title + text. Red alerts always carry the ⚠ icon, never colour alone. */
export default function Alert({ tone = "red", title, children, className = "" }: AlertProps) {
  const { box, icon } = tones[tone];
  return (
    <div
      role={tone === "red" ? "alert" : "status"}
      className={`flex gap-3 rounded-2xl border p-4 ${box} ${className}`}
    >
      {icon}
      <div className="min-w-0 text-sm">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? "text-ink mt-1" : "text-ink"}>{children}</div>}
      </div>
    </div>
  );
}
