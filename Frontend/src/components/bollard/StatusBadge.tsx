import type { ReactNode } from "react";

interface StatusBadgeProps {
  tone: "success" | "warning" | "danger" | "neutral";
  children: ReactNode;
}

const toneClasses = {
  success: "border-success/20 bg-success-background text-success",
  warning: "border-warning/20 bg-warning-background text-warning",
  danger: "border-destructive/20 bg-destructive-background text-destructive",
  neutral: "border-border bg-muted text-muted-foreground",
} as const;

export function StatusBadge({ tone, children }: StatusBadgeProps) {
  return (
    <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${toneClasses[tone]}`}>
      {children}
    </span>
  );
}
