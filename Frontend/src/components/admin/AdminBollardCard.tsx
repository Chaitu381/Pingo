import {
  Bot,
  ChevronRight,
  Clock3,
  Lightbulb,
  LoaderCircle,
  MapPin,
} from "lucide-react";
import type { Bollard } from "../../types/bollard";
import { getSubscriptionStatus } from "../../utils/bollard";
import { StatusBadge } from "../bollard/StatusBadge";

interface AdminBollardCardProps {
  bollard: Bollard;
  busyLight?: boolean;
  busyGemini?: boolean;
  ordinal: number;
  onToggleLight: (enabled: boolean) => void;
  onToggleGemini: (enabled: boolean) => void;
  onManage: () => void;
}

function InlineSwitch({
  checked,
  busy,
  label,
  onChange,
}: {
  checked: boolean;
  busy?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={busy}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 ${
        checked ? "bg-primary-blue" : "bg-slate-300"
      }`}
    >
      {busy ? (
        <LoaderCircle
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 animate-spin text-white"
          size={16}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-6" : "translate-x-0"
          }`}
        />
      )}
    </button>
  );
}

export function AdminBollardCard({
  bollard,
  busyLight = false,
  busyGemini = false,
  ordinal,
  onToggleLight,
  onToggleGemini,
  onManage,
}: AdminBollardCardProps) {
  const subscriptionStatus = getSubscriptionStatus(
    bollard.subscription.available ? bollard.subscription.daysRemaining : null,
  );

  const subscriptionLabel =
    subscriptionStatus === "expired"
      ? "Expired"
      : subscriptionStatus === "unavailable"
        ? "Subscription unavailable"
        : `${bollard.subscription.daysRemaining} days remaining`;

  return (
    <article className="min-w-0 rounded-[18px] border border-slate-200 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(15,23,42,0.09)]">
      <header className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold text-slate-950">
            Bollard {ordinal}
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-600">
            {bollard.id}{bollard.name && bollard.name !== bollard.id ? ` · ${bollard.name}` : ""}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-bold ${
            bollard.status === "online" ? "text-emerald-700" : "text-rose-700"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              bollard.status === "online" ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
          {bollard.status === "online" ? "Online" : "Offline"}
        </span>
      </header>

      <div className="mt-3 flex min-w-0 items-center gap-2 text-xs font-medium text-slate-500">
        <MapPin size={14} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{bollard.location || "Location unavailable"}</span>
      </div>

      <div className="mt-5 space-y-4 border-y border-slate-100 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${bollard.lightEnabled ? "bg-amber-50 text-amber-600" : "bg-slate-100 text-slate-500"}`}>
              <Lightbulb size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">Light</p>
              <p className="text-xs text-slate-500">{bollard.lightEnabled ? "On" : "Off"}</p>
            </div>
          </div>
          <InlineSwitch
            checked={bollard.lightEnabled}
            busy={busyLight}
            label={`${bollard.id} light`}
            onChange={onToggleLight}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${bollard.geminiEnabled ? "bg-violet-50 text-violet-600" : "bg-slate-100 text-slate-500"}`}>
              <Bot size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">Gemini</p>
              <p className="text-xs text-slate-500">{bollard.geminiEnabled ? "Enabled" : "Disabled"}</p>
            </div>
          </div>
          <InlineSwitch
            checked={bollard.geminiEnabled}
            busy={busyGemini}
            label={`${bollard.id} Gemini access`}
            onChange={onToggleGemini}
          />
        </div>
      </div>

      <div className="mt-4 flex min-w-0 items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
            Subscription
          </p>
          <div className="mt-1">
            <StatusBadge
              tone={
                subscriptionStatus === "active"
                  ? "success"
                  : subscriptionStatus === "expiring-soon"
                    ? "warning"
                    : subscriptionStatus === "expired"
                      ? "danger"
                      : "neutral"
              }
            >
              {subscriptionLabel}
            </StatusBadge>
          </div>
        </div>
        <span
          className="h-5 w-5 shrink-0 rounded-full border-2 border-white shadow ring-1 ring-slate-200"
          style={{ backgroundColor: bollard.color.hex }}
          aria-label={`Current light colour ${bollard.color.hex}`}
          role="img"
        />
      </div>

      <footer className="mt-5 flex items-center justify-between gap-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-medium text-slate-400">
          <Clock3 size={13} aria-hidden="true" />
          {bollard.lastUpdated || "No update"}
        </span>
        <button
          type="button"
          onClick={onManage}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-extrabold text-primary-blue transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue"
        >
          Manage
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}
