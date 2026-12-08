import { AlertCircle, CheckCircle2, Clock3, LoaderCircle } from "lucide-react";
import type { SaveState } from "../../types/admin";

interface SaveStateIndicatorProps {
  state: SaveState;
}

const labels: Record<SaveState, string> = {
  saved: "All changes saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  success: "Configuration updated",
  error: "Unable to save changes",
};

export function SaveStateIndicator({ state }: SaveStateIndicatorProps) {
  const isError = state === "error";
  const isWarning = state === "unsaved";
  const isSaving = state === "saving";
  const Icon = isError ? AlertCircle : isWarning ? Clock3 : isSaving ? LoaderCircle : CheckCircle2;
  const tone = isError
    ? "bg-destructive-background text-destructive"
    : isWarning
      ? "bg-warning-background text-warning"
      : "bg-success-background text-success";

  return (
    <span className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${tone}`} role="status" aria-live="polite">
      <Icon size={15} aria-hidden="true" className={isSaving ? "animate-spin motion-reduce:animate-none" : undefined} />
      {labels[state]}
    </span>
  );
}
