import type { ReactNode } from "react";

interface BollardStatusRowProps {
  label: string;
  children: ReactNode;
}

export function BollardStatusRow({ label, children }: BollardStatusRowProps) {
  return (
    <div className="grid min-w-0 gap-1 border-b border-border py-3 last:border-b-0 sm:grid-cols-[minmax(150px,0.8fr)_minmax(0,1.2fr)] sm:items-center sm:gap-4">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere] text-sm font-semibold text-foreground sm:text-right">
        {children}
      </dd>
    </div>
  );
}
