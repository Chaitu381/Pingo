import { RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AdminBollardDraft, SaveState } from "../../types/admin";
import type { Bollard } from "../../types/bollard";
import {
  applyColorToDraft,
  colorFromHexInput,
  colorFromRGBInputs,
  createAdminDraft,
  hasUnsavedAdminChanges,
  resetAdminDraft,
  validateRGBDraft,
  validateSubscriptionDraft,
  calculateExpiryDate,
} from "../../utils/admin";
import { calculateEstimatedCost, getSubscriptionStatus } from "../../utils/bollard";
import { BollardStatusRow } from "../bollard/BollardStatusRow";
import { StatusBadge } from "../bollard/StatusBadge";
import { SaveStateIndicator } from "../common/SaveStateIndicator";
import { ToggleControl } from "../common/ToggleControl";
import { RGBColorControl } from "./RGBColorControl";
import { SubscriptionControl } from "./SubscriptionControl";

interface AdminBollardPanelProps {
  bollard: Bollard;
  onSave: (bollardId: string, draft: AdminBollardDraft) => Promise<boolean>;
  embedded?: boolean;
}

const subscriptionLabels = {
  active: "Active",
  "expiring-soon": "Expiring soon",
  expired: "Expired",
  unavailable: "Unavailable",
} as const;

export function AdminBollardPanel({ bollard, onSave, embedded = false }: AdminBollardPanelProps) {
  const [draft, setDraft] = useState<AdminBollardDraft>(() => createAdminDraft(bollard));
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const statusTimeoutRef = useRef<number | null>(null);
  const validation = useMemo(() => validateRGBDraft(draft.color), [draft.color]);
  const subscriptionValidation = useMemo(() => validateSubscriptionDraft(draft.subscription), [draft.subscription]);
  const unsaved = useMemo(() => hasUnsavedAdminChanges(bollard, draft), [bollard, draft]);
  const hasColorErrors = Object.values(validation.errors).some(Boolean);
  const hasSubscriptionErrors = Object.values(subscriptionValidation.errors).some(Boolean);

  useEffect(() => () => {
    if (statusTimeoutRef.current !== null) window.clearTimeout(statusTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (saveState !== "saving" && saveState !== "unsaved") {
      setDraft(createAdminDraft(bollard));
    }
  }, [bollard, saveState]);

  const markUnsaved = () => setSaveState("unsaved");

  const updateToggle = (field: "lightEnabled" | "geminiEnabled", value: boolean) => {
    setDraft((current) => ({ ...current, [field]: value }));
    markUnsaved();
  };

  const handlePickerChange = (hex: string) => {
    const color = colorFromHexInput(hex);
    if (!color) return;
    setDraft((current) => applyColorToDraft(current, color));
    markUnsaved();
  };

  const handleHexChange = (hex: string) => {
    const color = colorFromHexInput(hex);
    setDraft((current) => color
      ? applyColorToDraft(current, color)
      : { ...current, color: { ...current.color, hex } });
    markUnsaved();
  };

  const handleChannelChange = (channel: "red" | "green" | "blue", value: string) => {
    setDraft((current) => {
      const nextFields = { ...current.color, [channel]: value };
      const color = colorFromRGBInputs(nextFields.red, nextFields.green, nextFields.blue);
      return color
        ? applyColorToDraft(current, color)
        : { ...current, color: nextFields };
    });
    markUnsaved();
  };

  const handleSubscriptionChange = (field: "daysRemaining" | "tokensUsed" | "costPerToken", value: string) => {
    setDraft((current) => ({ ...current, subscription: { ...current.subscription, [field]: value } }));
    markUnsaved();
  };

  const handlePresetSelect = (hex: string) => {
    const color = colorFromHexInput(hex);
    if (!color) return;
    setDraft((current) => applyColorToDraft(current, color));
    markUnsaved();
  };

  const handleReset = () => {
    setDraft(resetAdminDraft(bollard));
    setSaveState("saved");
  };

  const handleSave = async () => {
    if (!unsaved || hasColorErrors || hasSubscriptionErrors || saveState === "saving") return;
    if (statusTimeoutRef.current !== null) window.clearTimeout(statusTimeoutRef.current);
    setSaveState("saving");
    const saved = await onSave(bollard.id, draft);
    if (!saved) setDraft(resetAdminDraft(bollard));
    setSaveState(saved ? "success" : "error");
    statusTimeoutRef.current = window.setTimeout(() => {
      setSaveState("saved");
    }, 2600);
  };

  const validSubscription = subscriptionValidation.subscription;
  const subscriptionStatus = getSubscriptionStatus(
    validSubscription?.daysRemaining ??
      (bollard.subscription.available ? bollard.subscription.daysRemaining : null),
  );
  const expiryDate = validSubscription
    ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(calculateExpiryDate(validSubscription.daysRemaining))
    : null;
  const estimatedCost = validSubscription
    ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(calculateEstimatedCost(validSubscription.tokensUsed, validSubscription.costPerToken))
    : null;
  const subscriptionTone = subscriptionStatus === "active" ? "success" : subscriptionStatus === "expiring-soon" ? "warning" : subscriptionStatus === "expired" ? "danger" : "neutral";
  const controlsDisabled = saveState === "saving";

  return (
    <article className={embedded ? "min-w-0 bg-transparent p-1 sm:p-0" : "min-w-0 rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6"} aria-labelledby={`admin-panel-${bollard.id}`}>
      <header className="flex min-w-0 flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Smart Bollard</p>
          <h2 id={`admin-panel-${bollard.id}`} className="mt-2 [overflow-wrap:anywhere] text-xl font-bold text-primary-navy">{bollard.id}</h2>
          <p className="mt-1 [overflow-wrap:anywhere] text-sm font-semibold text-foreground">{bollard.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">{bollard.location}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <StatusBadge tone={bollard.status === "online" ? "success" : "danger"}>{bollard.status === "online" ? "Online" : "Offline"}</StatusBadge>
          <span className="text-xs font-medium text-muted-foreground">Updated {bollard.lastUpdated}</span>
        </div>
      </header>

      <section className="mt-5" aria-labelledby={`device-${bollard.id}`}>
        <h3 id={`device-${bollard.id}`} className="text-base font-bold text-primary-navy">Device information</h3>
        <dl className="mt-2">
          <BollardStatusRow label="Bollard ID">{bollard.id}</BollardStatusRow>
          <BollardStatusRow label="Raspberry Pi ID">{bollard.raspberryPiId}</BollardStatusRow>
          <BollardStatusRow label="Name">{bollard.name}</BollardStatusRow>
          <BollardStatusRow label="Location">{bollard.location}</BollardStatusRow>
          <BollardStatusRow label="Connection">{bollard.status === "online" ? "Online" : "Offline"}</BollardStatusRow>
          <BollardStatusRow label="Last updated">{bollard.lastUpdated}</BollardStatusRow>
        </dl>
      </section>

      <section className="mt-6 space-y-3" aria-label={`Configuration controls for ${bollard.id}`}>
        <ToggleControl
          id={`light-${bollard.id}`}
          title="Light"
          description="Control the bollard illumination."
          checked={draft.lightEnabled}
          onChange={(value) => updateToggle("lightEnabled", value)}
          ariaLabel={`Light configuration for ${bollard.id}`}
          disabled={controlsDisabled}
        />
        <ToggleControl
          id={`gemini-${bollard.id}`}
          title="Gemini Access"
          description="Enable or disable AI-assisted bollard services."
          checked={draft.geminiEnabled}
          enabledLabel="Enabled"
          disabledLabel="Access disabled"
          onChange={(value) => updateToggle("geminiEnabled", value)}
          ariaLabel={`Gemini Access configuration for ${bollard.id}`}
          disabled={controlsDisabled}
        />
      </section>

      <RGBColorControl
        bollardId={bollard.id}
        draft={draft}
        errors={validation.errors}
        disabled={controlsDisabled}
        onPickerChange={handlePickerChange}
        onHexChange={handleHexChange}
        onChannelChange={handleChannelChange}
        onPresetSelect={handlePresetSelect}
      />

      <SubscriptionControl
        bollardId={bollard.id}
        values={draft.subscription}
        errors={subscriptionValidation.errors}
        status={subscriptionStatus}
        expiryDate={expiryDate}
        estimatedCost={estimatedCost}
        disabled={controlsDisabled}
        onChange={handleSubscriptionChange}
      />

      <section className="mt-6" aria-labelledby={`service-summary-${bollard.id}`}>
        <h3 id={`service-summary-${bollard.id}`} className="text-base font-bold text-primary-navy">Current service summary</h3>
        <dl className="mt-2">
          <BollardStatusRow label="Light status"><StatusBadge tone={draft.lightEnabled ? "success" : "neutral"}>{draft.lightEnabled ? "Enabled" : "Disabled"}</StatusBadge></BollardStatusRow>
          <BollardStatusRow label="Gemini Access"><StatusBadge tone={draft.geminiEnabled ? "success" : "neutral"}>{draft.geminiEnabled ? "Enabled" : "Access disabled"}</StatusBadge></BollardStatusRow>
          <BollardStatusRow label="Subscription status"><StatusBadge tone={subscriptionTone}>{subscriptionLabels[subscriptionStatus]}</StatusBadge></BollardStatusRow>
          <BollardStatusRow label="Days remaining">{validSubscription?.daysRemaining ?? (bollard.subscription.available ? bollard.subscription.daysRemaining : "Unavailable")}</BollardStatusRow>
          <BollardStatusRow label="Tokens used">{validSubscription?.tokensUsed ?? (bollard.subscription.available ? bollard.subscription.tokensUsed : "Unavailable")}</BollardStatusRow>
          <BollardStatusRow label="Cost per token">{validSubscription ? estimatedCost?.replace(/[^₹0-9.,]/g, "") : "Unavailable"}</BollardStatusRow>
          <BollardStatusRow label="Current colour">{draft.lastValidColor.hex}</BollardStatusRow>
        </dl>
      </section>

      <footer className="mt-6 flex min-w-0 flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        <SaveStateIndicator state={saveState === "success" || saveState === "error" || saveState === "saving" ? saveState : unsaved ? "unsaved" : "saved"} />
        <div className="grid gap-3 min-[430px]:grid-cols-2 sm:flex">
          <button
            type="button"
            onClick={handleReset}
            disabled={!unsaved || controlsDisabled}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-button border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw size={17} aria-hidden="true" /> Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!unsaved || hasColorErrors || hasSubscriptionErrors || controlsDisabled}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-button bg-primary-blue px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-muted-foreground"
          >
            <Save size={17} aria-hidden="true" /> Save Changes
          </button>
        </div>
      </footer>
    </article>
  );
}
