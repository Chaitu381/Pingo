import type { Bollard } from "../../types/bollard";
import { getSubscriptionStatus } from "../../utils/bollard";

interface UserOverviewProps {
  bollard: Bollard;
}

const capabilityGroups = [
  {
    title: "Smart Lighting",
    items: ["Remote light status monitoring", "RGB colour support", "Brightness-ready architecture", "Scheduled lighting-ready architecture", "Energy-efficient operation"],
  },
  {
    title: "Gemini Access",
    items: ["AI service activation status", "Subscription validity monitoring", "Token usage tracking", "Estimated token cost", "Expiry notifications"],
  },
  {
    title: "Device Monitoring",
    items: ["Online and offline state", "Last communication time", "Device identity", "Raspberry Pi identity", "Current configuration", "Health and service status"],
  },
  {
    title: "Security and Access",
    items: ["Role-based login", "Separate User and Admin permissions", "Protected administration controls", "Multiple Bollard assignments", "API-ready architecture"],
  },
] as const;

const subscriptionLabels = {
  active: "Active",
  "expiring-soon": "Expiring soon",
  expired: "Expired",
  unavailable: "Unavailable",
} as const;

export function UserOverview({ bollard }: UserOverviewProps) {
  const subscriptionStatus = getSubscriptionStatus(
    bollard.subscription.available ? bollard.subscription.daysRemaining : null,
  );
  const details = [
    ["Device ID", bollard.id],
    ["Raspberry Pi ID", bollard.raspberryPiId],
    ["Device type", "Smart Bollard"],
    ["Connectivity", bollard.status === "online" ? "Online" : "Offline"],
    ["Light capability", "RGB LED"],
    ["Gemini access", bollard.geminiEnabled ? "Enabled" : "Disabled"],
    ["Subscription status", subscriptionLabels[subscriptionStatus]],
    ["Remaining validity", bollard.subscription.available ? `${bollard.subscription.daysRemaining} days` : "Unavailable"],
    ["Token usage", bollard.subscription.available ? `${bollard.subscription.tokensUsed} tokens` : "Unavailable"],
        ["Last sync", bollard.lastUpdated],
  ] as const;

  return (
    <div className="space-y-6">
      <section className="rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-7" aria-labelledby="overview-title">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Platform information</p>
        <h1 id="overview-title" className="mt-2 text-2xl font-bold tracking-tight text-primary-navy sm:text-3xl">Smart Bollard Overview</h1>
        <p className="mt-4 max-w-4xl text-base leading-7 text-muted-foreground">
          The Arcot Smart Bollard is a connected outdoor lighting and intelligent access platform combining remote light monitoring, RGB colour management, Gemini-enabled services and subscription-based service tracking.
        </p>
        <p className="mt-3 max-w-4xl text-sm leading-6 text-muted-foreground">
          Values shown here are loaded from the authenticated Arcot backend API. Availability depends on the fields returned for the selected bollard.
        </p>
      </section>

      <section aria-labelledby="capabilities-title">
        <h2 id="capabilities-title" className="text-xl font-bold text-primary-navy">Platform Capabilities</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {capabilityGroups.map((group) => (
            <article key={group.title} className="rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6">
              <h3 className="text-lg font-bold text-foreground">{group.title}</h3>
              <ul className="mt-4 space-y-2 text-sm leading-6 text-muted-foreground">
                {group.items.map((item) => <li key={item} className="flex gap-2"><span aria-hidden="true">•</span><span>{item}</span></li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6" aria-labelledby="system-details-title">
        <h2 id="system-details-title" className="text-xl font-bold text-primary-navy">System Details</h2>
        <table className="mt-4 w-full table-fixed border-collapse text-left text-sm">
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-border bg-muted">
              <th scope="col" className="w-2/5 px-4 py-3 font-semibold text-foreground">Property</th>
              <th scope="col" className="px-4 py-3 font-semibold text-foreground">Current value</th>
            </tr>
          </thead>
          <tbody>
            {details.map(([label, value]) => (
              <tr key={label} className="block border-b border-border py-3 last:border-b-0 sm:table-row sm:py-0">
                <th scope="row" className="block px-0 py-1 font-medium text-muted-foreground sm:table-cell sm:px-4 sm:py-3">{label}</th>
                <td className="block [overflow-wrap:anywhere] px-0 py-1 font-semibold text-foreground sm:table-cell sm:px-4 sm:py-3">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
