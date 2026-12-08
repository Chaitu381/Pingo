import { CircleOff } from "lucide-react";

interface EmptyStateProps {
  message: string;
}

export function EmptyState({ message }: EmptyStateProps) {
  return (
    <section className="rounded-panel border border-border bg-surface p-8 text-center shadow-panel" role="status">
      <CircleOff className="mx-auto text-muted-foreground" size={32} aria-hidden="true" />
      <p className="mx-auto mt-4 max-w-xl text-base font-semibold text-foreground">{message}</p>
    </section>
  );
}
