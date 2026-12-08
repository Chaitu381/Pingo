import type { Bollard } from "../../types/bollard";
import { calculateEstimatedCost, getSubscriptionStatus } from "../../utils/bollard";
import { BollardStatusRow } from "../bollard/BollardStatusRow";
import { ColorPreview } from "../bollard/ColorPreview";
import { StatusBadge } from "../bollard/StatusBadge";

interface UserDashboardProps {
  bollard: Bollard;
}

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

const subscriptionLabels = {
  active: "Active",
  "expiring-soon": "Expiring soon",
  expired: "Expired",
  unavailable: "Unavailable",
} as const;

export function UserDashboard({ bollard }: UserDashboardProps) {
  const subscriptionStatus = getSubscriptionStatus(
    bollard.subscription.available ? bollard.subscription.daysRemaining : null,
  );
  const subscriptionTone = subscriptionStatus === "active" ? "success" : subscriptionStatus === "expiring-soon" ? "warning" : subscriptionStatus === "expired" ? "danger" : "neutral";

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.62fr)_minmax(280px,1fr)]">
      <div className="min-w-0 space-y-6">
        <section className="rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6" aria-labelledby="device-information-title">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Selected device</p>
          <h2 id="device-information-title" className="mt-2 text-xl font-bold text-primary-navy">Device Information</h2>
          <dl className="mt-4">
            <BollardStatusRow label="Bollard ID">{bollard.id}</BollardStatusRow>
            <BollardStatusRow label="Raspberry Pi ID">{bollard.raspberryPiId}</BollardStatusRow>
            <BollardStatusRow label="Bollard name">{bollard.name}</BollardStatusRow>
            <BollardStatusRow label="Location">{bollard.location}</BollardStatusRow>
            <BollardStatusRow label="Connection status">
              <StatusBadge tone={bollard.status === "online" ? "success" : "danger"}>
                {bollard.status === "online" ? "Online" : "Offline"}
              </StatusBadge>
            </BollardStatusRow>
            <BollardStatusRow label="Last updated">{bollard.lastUpdated}</BollardStatusRow>
          </dl>
        </section>

        <section className="rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6" aria-labelledby="service-status-title">
          <h2 id="service-status-title" className="text-xl font-bold text-primary-navy">Service Status</h2>
          <dl className="mt-4">
            <BollardStatusRow label="Light status">
              <StatusBadge tone={bollard.lightEnabled ? "success" : "neutral"}>{bollard.lightEnabled ? "Enabled" : "Disabled"}</StatusBadge>
            </BollardStatusRow>
            <BollardStatusRow label="Gemini access">
              <StatusBadge tone={bollard.geminiEnabled ? "success" : "neutral"}>{bollard.geminiEnabled ? "Enabled" : "Disabled"}</StatusBadge>
            </BollardStatusRow>
          </dl>
        </section>

        <section className="rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6" aria-labelledby="subscription-title">
          <h2 id="subscription-title" className="text-xl font-bold text-primary-navy">Subscription and Usage</h2>
          <dl className="mt-4">
            <BollardStatusRow label="Subscription status">
              <StatusBadge tone={subscriptionTone}>{subscriptionLabels[subscriptionStatus]}</StatusBadge>
            </BollardStatusRow>
            <BollardStatusRow label="Days remaining">{bollard.subscription.available ? bollard.subscription.daysRemaining : "Unavailable"}</BollardStatusRow>
            <BollardStatusRow label="Tokens used">{bollard.subscription.available ? bollard.subscription.tokensUsed : "Unavailable"}</BollardStatusRow>
            <BollardStatusRow label="Cost per token">{bollard.subscription.available ? currencyFormatter.format(bollard.subscription.costPerToken) : "Unavailable"}</BollardStatusRow>
            <BollardStatusRow label="Estimated usage cost">
              {bollard.subscription.available
                ? currencyFormatter.format(calculateEstimatedCost(bollard.subscription.tokensUsed, bollard.subscription.costPerToken))
                : "Unavailable"}
            </BollardStatusRow>
            <BollardStatusRow label="Hex value">{bollard.color.hex}</BollardStatusRow>
            <BollardStatusRow label="RGB values">{bollard.color.red}, {bollard.color.green}, {bollard.color.blue}</BollardStatusRow>
          </dl>
        </section>
      </div>

      <ColorPreview color={bollard.color} />
    </div>
  );
}
