import type { SubscriptionDraftFields, SubscriptionFieldErrors } from "../../types/admin";
import type { SubscriptionStatus } from "../../types/bollard";
import { StatusBadge } from "../bollard/StatusBadge";

interface Props {
  bollardId: string; values: SubscriptionDraftFields; errors: SubscriptionFieldErrors; status: SubscriptionStatus;
  expiryDate: string | null; estimatedCost: string | null; disabled?: boolean;
  onChange: (field: keyof SubscriptionDraftFields, value: string) => void;
}
const labels = { active: "Active", "expiring-soon": "Expiring soon", expired: "Expired", unavailable: "Unavailable" } as const;
export function SubscriptionControl({ bollardId, values, errors, status, expiryDate, estimatedCost, disabled = false, onChange }: Props) {
  const tone = status === "active" ? "success" : status === "expiring-soon" ? "warning" : status === "expired" ? "danger" : "neutral";
  const fields = [
    { key: "daysRemaining" as const, label: "Subscription days remaining", inputMode: "numeric" as const },
    { key: "tokensUsed" as const, label: "Tokens used", inputMode: "numeric" as const },
    { key: "costPerToken" as const, label: "Cost per token", inputMode: "decimal" as const },
  ];
  return <section className="mt-6 rounded-panel border border-border bg-muted/40 p-4 sm:p-5" aria-labelledby={`subscription-control-${bollardId}`}>
    <h3 id={`subscription-control-${bollardId}`} className="text-base font-bold text-primary-navy">Subscription and token configuration</h3>
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {fields.map(({ key, label, inputMode }) => { const id = `${key}-${bollardId}`; const error = errors[key]; return <div key={key} className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold text-foreground">{label}</label>
        <input id={id} type="text" inputMode={inputMode} value={values[key]} disabled={disabled} onChange={(e) => onChange(key, e.target.value)}
          aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
          className="mt-2 min-h-11 w-full min-w-0 rounded-button border border-input-border bg-surface px-3 py-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-60" />
        {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">{error}</p>}
      </div>; })}
    </div>
    <dl className="mt-5 grid gap-3 sm:grid-cols-2">
      <div><dt className="text-sm text-muted-foreground">Subscription status</dt><dd className="mt-1"><StatusBadge tone={tone}>{labels[status]}</StatusBadge></dd></div>
      <div><dt className="text-sm text-muted-foreground">Expiry date</dt><dd className="mt-1 font-semibold text-foreground">{expiryDate ?? "Unavailable"}</dd></div>
      <div><dt className="text-sm text-muted-foreground">Estimated total cost</dt><dd className="mt-1 font-semibold text-foreground">{estimatedCost ?? "Unavailable"}</dd></div>
    </dl>
  </section>;
}
