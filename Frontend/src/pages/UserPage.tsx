import {
  Activity,
  Bot,
  CheckCircle2,
  Clock3,
  Cpu,
  Lightbulb,
  MapPin,
  Palette,
  Power,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";

import { BollardSelector } from "../components/bollard/BollardSelector";
import { AlertMessage } from "../components/common/AlertMessage";
import { EmptyState } from "../components/common/EmptyState";
import { LoadingState } from "../components/common/LoadingState";
import { AppHeader } from "../components/layout/AppHeader";
import { PageContainer } from "../components/layout/PageContainer";
import { MobileUserPortal } from "../components/user/MobileUserPortal";
import { ColourWheel, hsvToRgb, rgbToHsv } from "../components/user/ColourWheel";

import {
  getBollardsForCurrentUser,
  getBollardStatus,
  updateBrightness,
  updateColor,
  updateLight,
} from "../services/bollardService";
import {
  getSession,
  logout,
} from "../services/authService";

import type {
  Bollard,
  RGBColor,
} from "../types/bollard";

import {
  calculateEstimatedCost,
  getSubscriptionStatus,
  hexToRgb,
  rgbToHex,
  USER_COLOR_PRESETS,
} from "../utils/bollard";

type UserTab = "dashboard" | "overview";

type PageState = {
  status: "loading" | "ready" | "error";
  bollards: Bollard[];
  error?: string;
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});


function getErrorMessage(
  error: unknown,
  fallback: string,
): string {
  return error instanceof Error
    ? error.message
    : fallback;
}

function colorsMatch(
  first: Bollard["color"],
  second: Bollard["color"],
): boolean {
  return (
    first.hex.toUpperCase() === second.hex.toUpperCase() &&
    first.red === second.red &&
    first.green === second.green &&
    first.blue === second.blue
  );
}

function Panel({
  title,
  icon,
  children,
  className = "",
  action,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section
      className={`overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_14px_40px_rgba(15,23,42,0.06)] ${className}`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            {icon}
          </div>
          <h2 className="text-base font-black text-slate-950">
            {title}
          </h2>
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: "success" | "warning" | "danger" | "neutral";
}) {
  const className =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : tone === "danger"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-slate-200 bg-slate-100 text-slate-600";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-extrabold ${className}`}
    >
      {label}
    </span>
  );
}

function MetricCard({
  icon,
  label,
  value,
  helper,
  accent = "blue",
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  helper?: string;
  accent?: "blue" | "emerald" | "violet" | "amber";
}) {
  const accentClass =
    accent === "emerald"
      ? "bg-emerald-50 text-emerald-600"
      : accent === "violet"
        ? "bg-violet-50 text-violet-600"
        : accent === "amber"
          ? "bg-amber-50 text-amber-600"
          : "bg-blue-50 text-blue-600";

  return (
    <div className="rounded-[22px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.05)]">
      <div className={`flex h-10 w-10 items-center justify-center rounded-2xl ${accentClass}`}>
        {icon}
      </div>
      <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
        {label}
      </p>
      <div className="mt-1 break-words text-lg font-black text-slate-950">
        {value}
      </div>
      {helper && (
        <p className="mt-1 text-xs font-semibold text-slate-400">
          {helper}
        </p>
      )}
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
  last = false,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 py-4 ${last ? "" : "border-b border-slate-100"}`}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <div className="mt-1 break-words text-sm font-extrabold text-slate-950">
          {value}
        </div>
      </div>
    </div>
  );
}

function DesktopDashboard({
  bollard,
  onUpdate,
  onUpdateBrightness,
  refreshing,
  onRefresh,
}: {
  bollard: Bollard;
  onUpdate: (
    bollardId: string,
    updates: Partial<Pick<Bollard, "lightEnabled" | "color">>,
  ) => Promise<boolean>;
  onUpdateBrightness: (bollardId: string, percent: number) => Promise<boolean>;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [lightEnabled, setLightEnabled] = useState(bollard.lightEnabled);
  const [color, setColor] = useState<RGBColor>(bollard.color);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [brightnessPercent, setBrightnessPercent] = useState<number | null>(() => {
    const raw = bollard.reportedBrightness ?? bollard.brightness;
    return raw === null ? null : Math.round((raw / 255) * 100);
  });
  const colorTimerRef = useRef<number | null>(null);
  const brightnessTimerRef = useRef<number | null>(null);
  const colorVersionRef = useRef(0);
  const brightnessVersionRef = useRef(0);

  useEffect(() => {
    setLightEnabled(bollard.lightEnabled);
    setColor(bollard.color);
    const raw = bollard.reportedBrightness ?? bollard.brightness;
    setBrightnessPercent(raw === null ? null : Math.round((raw / 255) * 100));
  }, [
    bollard.id,
    bollard.lightEnabled,
    bollard.color,
    bollard.brightness,
    bollard.reportedBrightness,
  ]);

  useEffect(
    () => () => {
      if (colorTimerRef.current !== null) window.clearTimeout(colorTimerRef.current);
      if (brightnessTimerRef.current !== null) window.clearTimeout(brightnessTimerRef.current);
    },
    [],
  );

  const isOnline = bollard.status === "online";
  const reportedLight = bollard.reportedLightEnabled ?? bollard.lightEnabled;
  const hsvColor = useMemo(() => rgbToHsv(color), [color]);

  const scheduleColor = (nextColor: RGBColor) => {
    setColor(nextColor);
    setMessage("Applying colour…");
    colorVersionRef.current += 1;
    const version = colorVersionRef.current;

    if (colorTimerRef.current !== null) window.clearTimeout(colorTimerRef.current);
    colorTimerRef.current = window.setTimeout(() => {
      void (async () => {
        const saved = await onUpdate(bollard.id, {
          color: nextColor,
        });
        if (version !== colorVersionRef.current) return;
        if (saved) {
          setMessage("Colour applied to the Smart Bollard.");
        } else {
          setColor(bollard.color);
          setMessage("The colour command failed. The confirmed backend value was restored.");
        }
      })();
    }, 220);
  };

  const updateHsvColor = (updates: Partial<ReturnType<typeof rgbToHsv>>) => {
    scheduleColor(hsvToRgb({ ...hsvColor, ...updates }));
  };

  const handlePowerToggle = async () => {
    if (saving || !isOnline) return;
    const next = !lightEnabled;
    setSaving(true);
    setMessage(next ? "Turning light on…" : "Turning light off…");
    try {
      const saved = await onUpdate(bollard.id, { lightEnabled: next });
      if (saved) {
        setLightEnabled(next);
        setMessage(next ? "Light turned on." : "Light turned off.");
      } else {
        setLightEnabled(bollard.lightEnabled);
        setMessage("The power command failed. The confirmed backend state was restored.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleHexChange = (value: string) => {
    const parsed = hexToRgb(value);
    if (parsed) scheduleColor(parsed);
  };

  const handleRgbChange = (channel: "red" | "green" | "blue", value: number) => {
    const bounded = Math.max(0, Math.min(255, Math.round(value)));
    const next = { ...color, [channel]: bounded };
    scheduleColor({
      ...next,
      hex: rgbToHex(next.red, next.green, next.blue),
    });
  };

  const handleBrightnessChange = (nextPercent: number) => {
    const bounded = Math.max(0, Math.min(100, Math.round(nextPercent)));
    setBrightnessPercent(bounded);
    setMessage("Applying brightness…");
    brightnessVersionRef.current += 1;
    const version = brightnessVersionRef.current;

    if (brightnessTimerRef.current !== null) window.clearTimeout(brightnessTimerRef.current);
    brightnessTimerRef.current = window.setTimeout(() => {
      void (async () => {
        const saved = await onUpdateBrightness(bollard.id, bounded);
        if (version !== brightnessVersionRef.current) return;
        if (saved) {
          setMessage(`Brightness command accepted at ${bounded}%.`);
        } else {
          const raw = bollard.reportedBrightness ?? bollard.brightness;
          setBrightnessPercent(raw === null ? null : Math.round((raw / 255) * 100));
          setMessage("The brightness command failed. The confirmed device value was restored.");
        }
      })();
    }, 220);
  };

  return (
    <div className="space-y-6">
      <Panel
        title="Current Light Colour"
        icon={<Lightbulb size={20} aria-hidden="true" />}
        action={
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={refreshing}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} aria-hidden="true" />
            Refresh
          </button>
        }
      >
        <div
          className="relative overflow-hidden rounded-[22px] px-6 py-7 text-white shadow-[0_14px_34px_rgba(15,23,42,0.10)] sm:px-8"
          style={{
            background: `linear-gradient(110deg, ${color.hex} 0%, ${color.hex}E8 58%, #EAF2FF 150%)`,
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/28 via-slate-950/5 to-transparent" />
          <div className="relative flex min-h-44 items-center justify-between gap-6">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.14em] text-white/75">
                Selected colour
              </p>
              <p className="mt-2 text-3xl font-black tracking-tight">{color.hex.toUpperCase()}</p>
              <p className="mt-2 text-sm font-bold text-white/80">
                RGB {color.red} / {color.green} / {color.blue}
              </p>
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={lightEnabled}
                  onClick={() => void handlePowerToggle()}
                  disabled={saving || !isOnline}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-black shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    lightEnabled ? "bg-white text-blue-700" : "bg-slate-950/80 text-white"
                  }`}
                >
                  <Power size={18} aria-hidden="true" />
                  {saving ? "Applying…" : lightEnabled ? "Light On" : "Light Off"}
                </button>
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-white/85">
                  <span className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-300" : "bg-rose-300"}`} />
                  {isOnline ? "Online" : "Offline"}
                </span>
              </div>
            </div>

            <div className="hidden h-36 w-28 shrink-0 items-end justify-center lg:flex" aria-hidden="true">
              <div className="relative h-32 w-20">
                <div className="absolute left-1/2 top-0 h-14 w-14 -translate-x-1/2 rounded-t-2xl border border-white/55 bg-white/15 backdrop-blur" />
                <div className="absolute left-1/2 top-7 h-20 w-7 -translate-x-1/2 rounded-b-md bg-slate-900 shadow-xl" />
                <div className="absolute bottom-0 left-1/2 h-4 w-20 -translate-x-1/2 rounded-[50%] bg-slate-900/90" />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-sm font-black text-slate-950">Quick Colours</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {USER_COLOR_PRESETS.map((preset) => {
              const selected = color.hex.toUpperCase() === preset.hex.toUpperCase();
              return (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => handleHexChange(preset.hex)}
                  disabled={saving || !isOnline}
                  aria-label={`Select ${preset.name}`}
                  className={`h-11 w-11 rounded-full border-4 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 ${
                    selected ? "border-blue-600 shadow-md" : "border-white ring-1 ring-slate-200"
                  }`}
                  style={{ backgroundColor: preset.hex }}
                />
              );
            })}
          </div>
        </div>

        <div className="-mx-5 mt-6 grid border-t border-slate-200 sm:-mx-5 lg:grid-cols-2">
          <div className="border-b border-slate-200 p-5 lg:border-b-0 lg:border-r">
            <p className="text-sm font-black text-slate-950">Colour Picker</p>
            <div className="mt-5 flex justify-center">
              <ColourWheel
                hsv={hsvColor}
                color={color}
                disabled={saving || !isOnline}
                sizeClassName="max-w-[310px]"
                onChange={updateHsvColor}
              />
            </div>
            <label className="mt-5 block">
              <span className="mb-2 block text-xs font-black uppercase tracking-[0.1em] text-slate-400">HEX colour</span>
              <input
                value={color.hex}
                maxLength={7}
                onChange={(event) => handleHexChange(event.target.value)}
                disabled={saving || !isOnline}
                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-black uppercase text-slate-950 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                aria-label="Hex colour"
              />
            </label>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-black text-slate-950">Brightness</p>
              <span className="text-sm font-black text-blue-600">
                {brightnessPercent === null ? "—" : `${brightnessPercent}%`}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-[20px_minmax(0,1fr)_20px] items-center gap-3">
              <Sun size={15} className="text-amber-500" aria-hidden="true" />
              <input
                aria-label="Brightness"
                type="range"
                min="0"
                max="100"
                value={brightnessPercent ?? 100}
                onChange={(event) => handleBrightnessChange(Number(event.target.value))}
                disabled={saving || !lightEnabled || !isOnline}
                className="h-2 w-full cursor-pointer accent-blue-600 disabled:opacity-45"
              />
              <Sun size={20} className="text-amber-500" aria-hidden="true" />
            </div>

            <div className="mt-8">
              <p className="text-sm font-black text-slate-950">RGB Values</p>
              <div className="mt-4 space-y-4">
                {(
                  [
                    ["R", "red", color.red, "text-rose-500"],
                    ["G", "green", color.green, "text-emerald-500"],
                    ["B", "blue", color.blue, "text-blue-500"],
                  ] as const
                ).map(([label, channel, value, tone]) => (
                  <div key={channel} className="grid grid-cols-[22px_58px_minmax(0,1fr)] items-center gap-3">
                    <span className={`text-sm font-black ${tone}`}>{label}</span>
                    <span className="rounded-lg bg-slate-50 px-2 py-1.5 text-center text-xs font-black text-slate-700">{value}</span>
                    <input
                      aria-label={`${label} colour channel`}
                      type="range"
                      min="0"
                      max="255"
                      value={value}
                      onChange={(event) => handleRgbChange(channel, Number(event.target.value))}
                      disabled={saving || !isOnline}
                      className="h-2 w-full cursor-pointer accent-blue-600 disabled:opacity-45"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {message && (
          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-sm font-semibold ${
              /failed|unable|rejected|error/i.test(message)
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-blue-200 bg-blue-50 text-blue-700"
            }`}
          >
            {message}
          </div>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Device status" icon={isOnline ? <Wifi size={20} /> : <WifiOff size={20} />}>
          <InfoRow icon={isOnline ? <Wifi size={18} /> : <WifiOff size={18} />} label="Connection" value={isOnline ? "Online" : "Offline"} />
          <InfoRow icon={<Lightbulb size={18} />} label="Requested light" value={bollard.lightEnabled ? "Enabled" : "Disabled"} />
          <InfoRow icon={<CheckCircle2 size={18} />} label="Reported light" value={reportedLight ? "Enabled" : "Disabled"} />
          <InfoRow icon={<Clock3 size={18} />} label="Last updated" value={bollard.lastUpdated || "Not reported"} last />
        </Panel>

        <Panel title="Selected Bollard" icon={<Radio size={20} />}>
          <InfoRow icon={<Radio size={18} />} label="Bollard ID" value={bollard.id} />
          <InfoRow icon={<MapPin size={18} />} label="Location" value={bollard.location || "Not available"} />
          <InfoRow icon={<Bot size={18} />} label="Gemini" value={bollard.geminiEnabled ? "Enabled" : "Disabled"} />
          <InfoRow icon={<Palette size={18} />} label="Reported colour" value={bollard.reportedColor?.hex?.toUpperCase() || "Not reported"} last />
        </Panel>
      </div>
    </div>
  );
}

function DesktopOverview({
  bollard,
}: {
  bollard: Bollard;
}) {
  const isOnline = bollard.status === "online";
  const subscriptionStatus = getSubscriptionStatus(
    bollard.subscription.available ? bollard.subscription.daysRemaining : null,
  );
  const subscriptionLabel =
    subscriptionStatus === "active"
      ? "Active"
      : subscriptionStatus === "expiring-soon"
        ? "Expiring soon"
        : subscriptionStatus === "expired"
          ? "Expired"
          : "Unavailable";
  const subscriptionTone =
    subscriptionStatus === "active"
      ? "success"
      : subscriptionStatus === "expiring-soon"
        ? "warning"
        : subscriptionStatus === "expired"
          ? "danger"
          : "neutral";

  const estimatedCost = calculateEstimatedCost(
    bollard.subscription.tokensUsed,
    bollard.subscription.costPerToken,
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={<Radio size={20} />}
          label="Bollard ID"
          value={bollard.id}
          accent="blue"
        />
        <MetricCard
          icon={<Cpu size={20} />}
          label="Raspberry Pi"
          value={bollard.raspberryPiId || "Not available"}
          accent="violet"
        />
        <MetricCard
          icon={isOnline ? <Wifi size={20} /> : <WifiOff size={20} />}
          label="Connection"
          value={isOnline ? "Online" : "Offline"}
          accent={isOnline ? "emerald" : "amber"}
        />
        <MetricCard
          icon={<Bot size={20} />}
          label="Gemini"
          value={bollard.geminiEnabled ? "Enabled" : "Disabled"}
          accent="violet"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Device information"
          icon={<Cpu size={20} aria-hidden="true" />}
        >
          <InfoRow
            icon={<Radio size={18} />}
            label="Bollard ID"
            value={bollard.id}
          />
          <InfoRow
            icon={<Cpu size={18} />}
            label="Raspberry Pi ID"
            value={bollard.raspberryPiId || "Not available"}
          />
          <InfoRow
            icon={<Lightbulb size={18} />}
            label="Device name"
            value={bollard.name || "Not available"}
          />
          <InfoRow
            icon={<MapPin size={18} />}
            label="Installation location"
            value={bollard.location || "Not available"}
          />
          <InfoRow
            icon={<Clock3 size={18} />}
            label="Last updated"
            value={bollard.lastUpdated || "Not reported"}
            last
          />
        </Panel>

        <Panel
          title="Service and subscription"
          icon={<ShieldCheck size={20} aria-hidden="true" />}
        >
          <InfoRow
            icon={<Bot size={18} />}
            label="Gemini access"
            value={bollard.geminiEnabled ? "Enabled" : "Disabled"}
          />
          <InfoRow
            icon={<ShieldCheck size={18} />}
            label="Subscription status"
            value={
              <StatusBadge
                label={subscriptionLabel}
                tone={subscriptionTone}
              />
            }
          />
          <InfoRow
            icon={<Clock3 size={18} />}
            label="Days remaining"
            value={bollard.subscription.available ? `${bollard.subscription.daysRemaining}` : "Unavailable"}
          />
          <InfoRow
            icon={<Sparkles size={18} />}
            label="Tokens used"
            value={bollard.subscription.available ? `${bollard.subscription.tokensUsed}` : "Unavailable"}
          />
          <InfoRow
            icon={<Activity size={18} />}
            label="Cost per token"
            value={bollard.subscription.available
              ? currencyFormatter.format(bollard.subscription.costPerToken)
              : "Unavailable"}
          />
          <InfoRow
            icon={<Zap size={18} />}
            label="Estimated usage cost"
            value={bollard.subscription.available ? currencyFormatter.format(estimatedCost) : "Unavailable"}
            last
          />
        </Panel>
      </div>

      <Panel
        title="Requested and reported state"
        icon={<Activity size={20} aria-hidden="true" />}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={<Lightbulb size={20} />}
            label="Requested light"
            value={bollard.lightEnabled ? "Enabled" : "Disabled"}
            accent="amber"
          />
          <MetricCard
            icon={<CheckCircle2 size={20} />}
            label="Reported light"
            value={
              (bollard.reportedLightEnabled ?? bollard.lightEnabled)
                ? "Enabled"
                : "Disabled"
            }
            accent="emerald"
          />
          <MetricCard
            icon={<Palette size={20} />}
            label="Requested colour"
            value={bollard.color.hex.toUpperCase()}
            helper={`RGB ${bollard.color.red}, ${bollard.color.green}, ${bollard.color.blue}`}
            accent="violet"
          />
          <MetricCard
            icon={<Palette size={20} />}
            label="Reported colour"
            value={bollard.reportedColor?.hex?.toUpperCase() || "Not reported"}
            accent="blue"
          />
        </div>
      </Panel>
    </div>
  );
}

export function UserPage() {
  const navigate = useNavigate();
  const session = getSession();

  const [activeTab, setActiveTab] =
    useState<UserTab>("dashboard");
  const [selectedId, setSelectedId] =
    useState("");
  const [refreshing, setRefreshing] =
    useState(false);
  const writeInFlightRef = useRef(false);
  const [state, setState] =
    useState<PageState>({
      status: "loading",
      bollards: [],
    });

  const loadBollards = useCallback(
    async (showLoading = true) => {
      if (showLoading) {
        setState((current) => ({
          ...current,
          status: "loading",
          error: undefined,
        }));
      }

      try {
        const bollards = await getBollardsForCurrentUser();

        setState({
          status: "ready",
          bollards,
          error: undefined,
        });

        setSelectedId((current) =>
          bollards.some((item) => item.id === current)
            ? current
            : (bollards[0]?.id ?? ""),
        );
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Unable to load bollards.",
        );

        if (showLoading) {
          setState({
            status: "error",
            bollards: [],
            error: message,
          });
        } else {
          setState((current) => ({
            ...current,
            error: message,
          }));
        }
      }
    },
    [],
  );

  useEffect(() => {
    void loadBollards(true);
  }, [loadBollards]);

  useEffect(() => {
    let inFlight = false;
    const poll = async () => {
      if (
        inFlight ||
        document.visibilityState !== "visible" ||
        writeInFlightRef.current
      ) return;
      inFlight = true;
      try {
        await loadBollards(false);
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 15_000);

    return () => {
      window.clearInterval(timer);
    };
  }, [loadBollards]);

  useEffect(() => {
    if (!selectedId) return;

    let cancelled = false;
    let inFlight = false;

    const refreshSelectedStatus = async () => {
      if (
        inFlight ||
        document.visibilityState !== "visible" ||
        writeInFlightRef.current
      ) return;
      inFlight = true;
      try {
        const updatedStatus = await getBollardStatus(selectedId);

        if (cancelled) return;

        setState((current) => ({
          ...current,
          bollards: current.bollards.map((item) =>
            item.id === selectedId
              ? {
                  ...item,
                  status: updatedStatus.status,
                  reportedLightEnabled:
                    updatedStatus.reportedLightEnabled,
                  reportedColor:
                    updatedStatus.reportedColor,
                  brightness: updatedStatus.brightness,
                  reportedBrightness: updatedStatus.reportedBrightness,
                  commandVersion:
                    updatedStatus.commandVersion,
                  lastUpdated:
                    updatedStatus.lastUpdated,
                }
              : item,
          ),
        }));
      } catch (error) {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            error: getErrorMessage(error, "Unable to refresh device status."),
          }));
        }
      } finally {
        inFlight = false;
      }
    };

    void refreshSelectedStatus();

    const timer = window.setInterval(() => {
      void refreshSelectedStatus();
    }, 10_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedId]);

  const selectedBollard = useMemo(
    () =>
      state.bollards.find(
        (item) => item.id === selectedId,
      ) ??
      state.bollards[0] ??
      null,
    [state.bollards, selectedId],
  );

  if (!session) {
    return null;
  }

  const handleLogout = async () => {
    await logout();
    navigate("/login", {
      replace: true,
    });
  };

  const handleUserUpdate = async (
    bollardId: string,
    updates: Partial<Pick<Bollard, "lightEnabled" | "color">>,
  ): Promise<boolean> => {
    const currentBollard = state.bollards.find(
      (item) => item.id === bollardId,
    );

    if (!currentBollard) {
      setState((current) => ({
        ...current,
        error: "The selected bollard is no longer available.",
      }));
      return false;
    }

    writeInFlightRef.current = true;
    try {
      let confirmed = currentBollard;

      if (
        updates.lightEnabled !== undefined &&
        confirmed.lightEnabled !== updates.lightEnabled
      ) {
        confirmed = await updateLight(confirmed, {
          lightEnabled: updates.lightEnabled,
          color: confirmed.color,
        });
      }

      if (
        updates.color !== undefined &&
        !colorsMatch(confirmed.color, updates.color)
      ) {
        confirmed = await updateColor(confirmed, updates.color);
      }

      setState((current) => ({
        ...current,
        status: "ready",
        error: undefined,
        bollards: current.bollards.map(
          (item) =>
            item.id === bollardId
              ? confirmed
              : item,
        ),
      }));

      return true;
    } catch (error) {
      const message = getErrorMessage(
        error,
        "The backend did not save the requested bollard setting.",
      );

      try {
        const refreshed =
          await getBollardsForCurrentUser();

        setState({
          status: "ready",
          bollards: refreshed,
          error: message,
        });

        setSelectedId((current) =>
          refreshed.some(
            (item) => item.id === current,
          )
            ? current
            : (refreshed[0]?.id ?? ""),
        );
      } catch {
        setState((current) => ({
          ...current,
          error: message,
        }));
      }

      return false;
    } finally {
      writeInFlightRef.current = false;
    }
  };

  const handleBrightnessUpdate = async (
    bollardId: string,
    percent: number,
  ): Promise<boolean> => {
    const currentBollard = state.bollards.find((item) => item.id === bollardId);

    if (!currentBollard) return false;

    writeInFlightRef.current = true;
    try {
      const confirmed = await updateBrightness(currentBollard, percent);
      setState((current) => ({
        ...current,
        error: undefined,
        bollards: current.bollards.map((item) =>
          item.id === bollardId ? confirmed : item,
        ),
      }));
      return true;
    } catch (error) {
      setState((current) => ({
        ...current,
        error: getErrorMessage(error, "The brightness command failed."),
      }));
      return false;
    } finally {
      writeInFlightRef.current = false;
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);

    try {
      await loadBollards(false);

      if (selectedId) {
        const updatedStatus =
          await getBollardStatus(selectedId);

        setState((current) => ({
          ...current,
          bollards: current.bollards.map(
            (item) =>
              item.id === selectedId
                ? {
                    ...item,
                    status:
                      updatedStatus.status,
                    reportedLightEnabled:
                      updatedStatus.reportedLightEnabled,
                    reportedColor:
                      updatedStatus.reportedColor,
                    brightness: updatedStatus.brightness,
                    reportedBrightness: updatedStatus.reportedBrightness,
                    commandVersion:
                      updatedStatus.commandVersion,
                    lastUpdated:
                      updatedStatus.lastUpdated,
                  }
                : item,
          ),
        }));
      }
    } catch (error) {
      setState((current) => ({
        ...current,
        error: getErrorMessage(
          error,
          "Unable to refresh bollard data.",
        ),
      }));
    } finally {
      setRefreshing(false);
    }
  };

  const content =
    state.status === "loading" ? (
      <LoadingState message="Loading assigned Smart Bollards…" />
    ) : state.status === "error" ? (
      <div className="space-y-4">
        <AlertMessage tone="error">
          {state.error ?? "Unable to load bollards."}
        </AlertMessage>

        <button
          type="button"
          onClick={() => void loadBollards(true)}
          className="min-h-11 rounded-button bg-primary-blue px-5 font-semibold text-white"
        >
          Retry
        </button>
      </div>
    ) : !selectedBollard ? (
      <EmptyState message="No Smart Bollards are currently assigned to this account." />
    ) : null;

  return (
    <div className="min-h-screen bg-[#F4F7FB]">
      <div className="md:hidden">
        {content ?? (
          <MobileUserPortal
            bollards={state.bollards}
            selectedBollard={selectedBollard!}
            onSelectBollard={setSelectedId}
            onUpdateBollard={handleUserUpdate}
            onUpdateBrightness={handleBrightnessUpdate}
            onRefresh={handleManualRefresh}
            onLogout={() => void handleLogout()}
          />
        )}
      </div>

      <div className="hidden md:block">
        <AppHeader
          session={session}
          onLogout={handleLogout}
          activeUserTab={activeTab}
          onUserTabChange={setActiveTab}
        />

        <main>
          <PageContainer className="py-6">
            {content ?? (
              <div className="space-y-6">
                {state.error && (
                  <AlertMessage tone="error">
                    {state.error}
                  </AlertMessage>
                )}

                <section className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_14px_40px_rgba(15,23,42,0.06)]">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-blue-600">
                        User portal
                      </p>
                      <h1 className="mt-1 text-2xl font-black text-slate-950">
                        {activeTab === "dashboard"
                          ? "Smart Bollard Dashboard"
                          : "Bollard Overview"}
                      </h1>
                    </div>

                    <div className="w-full lg:max-w-md">
                      <BollardSelector
                        bollards={state.bollards}
                        selectedId={selectedBollard!.id}
                        onChange={setSelectedId}
                      />
                    </div>
                  </div>
                </section>

                {activeTab === "dashboard" ? (
                  <DesktopDashboard
                    bollard={selectedBollard!}
                    onUpdate={handleUserUpdate}
                    onUpdateBrightness={handleBrightnessUpdate}
                    refreshing={refreshing}
                    onRefresh={handleManualRefresh}
                  />
                ) : (
                  <DesktopOverview
                    bollard={selectedBollard!}
                  />
                )}
              </div>
            )}
          </PageContainer>
        </main>
      </div>
    </div>
  );
}
