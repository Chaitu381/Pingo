import {
  AlertTriangle,
  CircleCheck,
  RadioTower,
  WifiOff,
} from "lucide-react";
import type { Bollard } from "../../types/bollard";
import { getSubscriptionStatus } from "../../utils/bollard";

interface AdminSummaryProps {
  bollards: readonly Bollard[];
}

export function AdminSummary({ bollards }: AdminSummaryProps) {
  const onlineCount = bollards.filter((bollard) => bollard.status === "online").length;
  const offlineCount = bollards.length - onlineCount;
  const expiringCount = bollards.filter(
    (bollard) =>
      getSubscriptionStatus(
        bollard.subscription.available
          ? bollard.subscription.daysRemaining
          : null,
      ) === "expiring-soon",
  ).length;

  const items = [
    { label: "Total Bollards", value: bollards.length, icon: RadioTower },
    { label: "Online", value: onlineCount, icon: CircleCheck },
    { label: "Offline", value: offlineCount, icon: WifiOff },
    { label: "Expiring Soon", value: expiringCount, icon: AlertTriangle },
  ];

  return (
    <section
      aria-label="Administration summary"
      className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-4"
    >
      {items.map(({ label, value, icon: Icon }) => (
        <div
          key={label}
          className="flex min-w-[156px] items-center gap-3 rounded-[16px] border border-slate-200 bg-white px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.05)] md:min-w-0"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary-blue">
            <Icon size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
              {label}
            </p>
            <p className="mt-0.5 text-2xl font-extrabold text-slate-950">
              {value}
            </p>
          </div>
        </div>
      ))}
    </section>
  );
}
