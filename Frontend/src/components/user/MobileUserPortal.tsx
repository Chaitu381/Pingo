import {
  Bot,
  ChevronDown,
  Clock3,
  Cpu,
  Lightbulb,
  LoaderCircle,
  LogOut,
  MapPin,
  Palette,
  Radio,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { askGemini, getAiUsage, type AiUsage } from "../../services/aiService";
import {
  setBulbBrightness,
  setBulbPower,
  setBulbRgb,
} from "../../services/bulbService";
import type { Bollard, RGBColor } from "../../types/bollard";
import {
  calculateEstimatedCost,
  getSubscriptionStatus,
  hexToRgb,
  USER_COLOR_PRESETS,
} from "../../utils/bollard";
import { ColourWheel, hsvToRgb, rgbToHsv, type HSVColor } from "./ColourWheel";

export type MobileUserTab = "light" | "gemini" | "overview";

interface MobileUserPortalProps {
  bollards: Bollard[];
  selectedBollard: Bollard;
  onSelectBollard: (bollardId: string) => void;
  onUpdateBollard: (
    bollardId: string,
    updates: Partial<Pick<Bollard, "lightEnabled" | "color">>,
  ) => Promise<boolean>;
  onUpdateBrightness: (bollardId: string, percent: number) => Promise<boolean>;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

function ordinalLabel(bollards: Bollard[], bollardId: string) {
  const index = bollards.findIndex((bollard) => bollard.id === bollardId);
  return `Bollard ${index >= 0 ? index + 1 : 1}`;
}

function DetailRow({
  label,
  value,
  icon,
  last = false,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  last?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 py-4 ${last ? "" : "border-b border-slate-100"}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">{label}</p>
        <p className="mt-0.5 break-words text-sm font-extrabold text-slate-950">{value}</p>
      </div>
    </div>
  );
}

export function MobileUserPortal(props: MobileUserPortalProps) {
  return <MobileUserPortalContent key={props.selectedBollard.id} {...props} />;
}

function MobileUserPortalContent({
  bollards,
  selectedBollard,
  onSelectBollard,
  onUpdateBollard,
  onUpdateBrightness,
  onRefresh,
  onLogout,
}: MobileUserPortalProps) {
  const [activeTab, setActiveTab] = useState<MobileUserTab>("light");
  const [lightEnabled, setLightEnabled] = useState(selectedBollard.lightEnabled);
  const [color, setColor] = useState<RGBColor>(selectedBollard.color);
  const [savingPower, setSavingPower] = useState(false);
  const [message, setMessage] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsage | null>(null);
  const [brightnessPercent, setBrightnessPercent] = useState<number | null>(() => {
    const raw = selectedBollard.reportedBrightness ?? selectedBollard.brightness;
    return raw === null ? null : Math.round((raw / 255) * 100);
  });

  const colorTimerRef = useRef<number | null>(null);
  const brightnessTimerRef = useRef<number | null>(null);
  const colorRequestVersionRef = useRef(0);
  const brightnessRequestVersionRef = useRef(0);
  const messageTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLightEnabled(selectedBollard.lightEnabled);
    setColor(selectedBollard.color);
    const raw = selectedBollard.reportedBrightness ?? selectedBollard.brightness;
    setBrightnessPercent(raw === null ? null : Math.round((raw / 255) * 100));
  }, [
    selectedBollard.id,
    selectedBollard.lightEnabled,
    selectedBollard.color,
    selectedBollard.brightness,
    selectedBollard.reportedBrightness,
  ]);

  useEffect(
    () => () => {
      if (colorTimerRef.current !== null) window.clearTimeout(colorTimerRef.current);
      if (brightnessTimerRef.current !== null) window.clearTimeout(brightnessTimerRef.current);
      if (messageTimerRef.current !== null) window.clearTimeout(messageTimerRef.current);
    },
    [],
  );

  const showMessage = (nextMessage: string, keepLonger = false) => {
    setMessage(nextMessage);
    if (messageTimerRef.current !== null) window.clearTimeout(messageTimerRef.current);
    messageTimerRef.current = window.setTimeout(
      () => setMessage(""),
      keepLonger ? 5200 : 2600,
    );
  };

  const isOnline = selectedBollard.status === "online";
  const hsvColor = useMemo(() => rgbToHsv(color), [color]);
  const deviceLabel = ordinalLabel(bollards, selectedBollard.id);
  const backendName =
    selectedBollard.name && selectedBollard.name.toLowerCase() !== selectedBollard.id.toLowerCase()
      ? selectedBollard.name
      : deviceLabel;

  const usageSource =
    aiUsage ??
    (selectedBollard.subscription.available
      ? {
          tokensUsed: selectedBollard.subscription.tokensUsed,
          costPerToken: selectedBollard.subscription.costPerToken,
          daysRemaining: selectedBollard.subscription.daysRemaining,
          estimatedCost: calculateEstimatedCost(
            selectedBollard.subscription.tokensUsed,
            selectedBollard.subscription.costPerToken,
          ),
        }
      : null);

  const scheduleColorCommand = (nextColor: RGBColor) => {
    // Move the selector immediately so dragging never feels blocked by the network.
    setColor(nextColor);
    showMessage("Applying colour…");

    colorRequestVersionRef.current += 1;
    const version = colorRequestVersionRef.current;

    if (colorTimerRef.current !== null) {
      window.clearTimeout(colorTimerRef.current);
    }

    // Debounce physical RGB requests while the user is continuously dragging.
    colorTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          // 1. Change the real physical bulb.
          await setBulbRgb(nextColor);

          if (version !== colorRequestVersionRef.current) return;

          // 2. Persist the selected colour for this bollard.
          const saved = await onUpdateBollard(selectedBollard.id, {
            color: nextColor,
          });

          if (version !== colorRequestVersionRef.current) return;

          if (!saved) {
            showMessage(
              "Colour changed on the light, but the saved bollard state could not be updated.",
              true,
            );
            return;
          }

          showMessage("Colour updated");
        } catch (error) {
          if (version !== colorRequestVersionRef.current) return;

          setColor(selectedBollard.color);
          showMessage(
            error instanceof Error
              ? error.message
              : "Unable to change the physical light colour.",
            true,
          );
        }
      })();
    }, 180);
  };

  const updateHsvColor = (updates: Partial<HSVColor>) => {
    scheduleColorCommand(
      hsvToRgb({
        ...hsvColor,
        ...updates,
      }),
    );
  };

  const handleLightToggle = async () => {
    if (savingPower) return;

    const previous = lightEnabled;
    const next = !lightEnabled;

    // Optimistic UI gives immediate ON/OFF animation.
    setLightEnabled(next);
    setSavingPower(true);
    showMessage(next ? "Turning light on…" : "Turning light off…");

    try {
      // 1. Actuate the real physical light.
      await setBulbPower(next);

      // 2. Persist the application state for this bollard.
      const saved = await onUpdateBollard(selectedBollard.id, {
        lightEnabled: next,
      });

      if (!saved) {
        showMessage(
          "The light changed, but the saved bollard state could not be updated.",
          true,
        );

        // Re-fetch the latest confirmed state instead of pretending persistence succeeded.
        await onRefresh();
        return;
      }

      setLightEnabled(next);
      showMessage(next ? "Light turned on" : "Light turned off");
    } catch (error) {
      setLightEnabled(previous);
      showMessage(
        error instanceof Error
          ? error.message
          : "Unable to control the physical light.",
        true,
      );
    } finally {
      setSavingPower(false);
    }
  };

  const handleBrightnessChange = (nextPercent: number) => {
    const bounded = Math.max(0, Math.min(100, Math.round(nextPercent)));

    // Update the slider immediately.
    setBrightnessPercent(bounded);
    showMessage("Applying brightness…");

    brightnessRequestVersionRef.current += 1;
    const version = brightnessRequestVersionRef.current;

    if (brightnessTimerRef.current !== null) {
      window.clearTimeout(brightnessTimerRef.current);
    }

    brightnessTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          // Hardware endpoint expects 0-255, while the UI uses 0-100%.
          const physicalBrightness = Math.round((bounded / 100) * 255);

          // 1. Change the real physical bulb.
          await setBulbBrightness(physicalBrightness);

          if (version !== brightnessRequestVersionRef.current) return;

          // 2. Persist the user-facing percentage for this bollard.
          const saved = await onUpdateBrightness(selectedBollard.id, bounded);

          if (version !== brightnessRequestVersionRef.current) return;

          if (!saved) {
            showMessage(
              "Brightness changed on the light, but the saved bollard state could not be updated.",
              true,
            );
            return;
          }

          showMessage(`Brightness ${bounded}%`);
        } catch (error) {
          if (version !== brightnessRequestVersionRef.current) return;

          const raw = selectedBollard.reportedBrightness ?? selectedBollard.brightness;
          setBrightnessPercent(raw === null ? null : Math.round((raw / 255) * 100));

          showMessage(
            error instanceof Error
              ? error.message
              : "Unable to change the physical light brightness.",
            true,
          );
        }
      })();
    }, 180);
  };

  const submitQuestion = async () => {
    if (!question.trim() || asking || !selectedBollard.geminiEnabled) return;

    setAsking(true);
    try {
      setAnswer(await askGemini(selectedBollard.id, question.trim()));
      try {
        setAiUsage(await getAiUsage());
      } catch {
        // Usage is secondary to the answer and should not break chat.
      }
    } catch (error) {
      setAnswer(error instanceof Error ? error.message : "Unable to contact Gemini.");
    } finally {
      setAsking(false);
    }
  };

  const subscriptionStatus = getSubscriptionStatus(
    usageSource ? usageSource.daysRemaining : null,
  );
  const subscriptionText =
    subscriptionStatus === "expired"
      ? "Expired"
      : usageSource
        ? `${usageSource.daysRemaining} days remaining`
        : "Unavailable";

  return (
    <div className="min-h-[100dvh] max-w-[100vw] overflow-x-hidden bg-[#EEF3FA] pb-[calc(104px+env(safe-area-inset-bottom))] text-slate-950">
      <header className="sticky top-0 z-30 border-b border-white/60 bg-[#EEF3FA]/95 px-3 pb-3 pt-[calc(10px+env(safe-area-inset-top))] backdrop-blur-xl min-[390px]:px-4">
        <div className="mx-auto flex w-full max-w-lg items-center gap-3">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-[19px] bg-gradient-to-br from-blue-500 to-indigo-700 text-white shadow-[0_14px_30px_rgba(37,99,235,0.30)]">
            <Zap size={25} fill="currentColor" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.19em] text-blue-600">
              Arcot Smart Bollard
            </p>
            <div className="relative mt-1 min-w-0">
              <select
                aria-label="Select Smart Bollard"
                value={selectedBollard.id}
                onChange={(event) => onSelectBollard(event.target.value)}
                disabled={bollards.length <= 1}
                className="h-9 w-full appearance-none truncate border-0 bg-transparent pr-7 text-[17px] font-black text-slate-950 outline-none disabled:opacity-100"
              >
                {bollards.map((bollard, index) => (
                  <option key={bollard.id} value={bollard.id}>
                    Bollard {index + 1} — {bollard.id}
                  </option>
                ))}
              </select>
              {bollards.length > 1 && (
                <ChevronDown
                  size={17}
                  className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-[17px] border border-slate-200 bg-white text-slate-600 shadow-[0_8px_20px_rgba(15,23,42,0.07)] transition active:scale-95"
          >
            <LogOut size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-3 py-2 min-[390px]:px-4 min-[390px]:py-3">
        {activeTab === "light" && (
          <section className="overflow-hidden rounded-[30px] border border-white/80 bg-white shadow-[0_22px_55px_rgba(15,23,42,0.10)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5">
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-[0.18em] text-blue-600">
                  Colour Studio
                </p>
                <h1 className="mt-1 truncate text-xl font-black tracking-tight text-slate-950">
                  Custom light colour
                </h1>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-500">
                  <span className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-rose-500"}`} />
                  {deviceLabel} · {isOnline ? "Online" : "Offline"}
                </p>
              </div>
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600">
                <Palette size={23} aria-hidden="true" />
              </div>
            </div>

            <div className="px-4 pb-6 pt-6 min-[390px]:px-5">
              <div
                className="relative mx-auto flex w-full max-w-[360px] justify-center rounded-full"
                style={{
                  filter: lightEnabled ? `drop-shadow(0 22px 35px ${color.hex}22)` : undefined,
                }}
              >
                <ColourWheel
                  hsv={hsvColor}
                  color={color}
                  lightEnabled={lightEnabled}
                  disabled={savingPower}
                  sizeClassName="max-w-[310px] min-[390px]:max-w-[332px]"
                  onChange={updateHsvColor}
                  centerContent={
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lightEnabled}
                      aria-label={lightEnabled ? "Turn light off" : "Turn light on"}
                      onClick={() => void handleLightToggle()}
                      disabled={savingPower}
                      className={`relative h-full w-full overflow-hidden rounded-full transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 disabled:cursor-not-allowed ${
                        lightEnabled ? "text-white" : "text-slate-300"
                      }`}
                      style={{
                        background: lightEnabled
                          ? `radial-gradient(circle at 30% 30%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.08) 18%, ${color.hex} 100%)`
                          : "linear-gradient(180deg, #111827 0%, #020617 100%)",
                        boxShadow: lightEnabled
                          ? `0 0 22px ${color.hex}66, inset 0 0 28px rgba(255,255,255,0.08)`
                          : "inset 0 0 18px rgba(255,255,255,0.03)",
                      }}
                    >
                      {/* ON glow pulse */}
                      {lightEnabled && !savingPower && (
                        <>
                          <span
                            className="pointer-events-none absolute inset-3 rounded-full opacity-50 blur-md animate-pulse"
                            style={{ backgroundColor: color.hex }}
                          />
                          <span className="pointer-events-none absolute inset-2 rounded-full border border-white/25 animate-ping" />
                        </>
                      )}

                      {/* top shine */}
                      <span className="pointer-events-none absolute inset-x-4 top-3 h-8 rounded-full bg-white/12 blur-sm" />

                      <span className="relative z-10 flex h-full flex-col items-center justify-center">
                        {savingPower ? (
                          <LoaderCircle size={30} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Lightbulb
                            size={34}
                            strokeWidth={2.4}
                            aria-hidden="true"
                            fill={lightEnabled ? "currentColor" : "none"}
                            className={lightEnabled ? "drop-shadow-[0_0_10px_rgba(255,255,255,0.9)]" : ""}
                          />
                        )}

                        <span className="mt-2 text-[11px] font-black uppercase tracking-[0.14em]">
                          {savingPower ? "Wait" : lightEnabled ? "Light On" : "Light Off"}
                        </span>

                        <span
                          className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black ${
                            lightEnabled ? "bg-white/18 text-white" : "bg-white/8 text-slate-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              lightEnabled ? "bg-emerald-300 animate-pulse" : "bg-rose-400"
                            }`}
                          />
                          {lightEnabled ? "ACTIVE" : "OFF"}
                        </span>
                      </span>
                    </button>
                  }
                />
              </div>

              <div className="mx-auto mt-5 flex max-w-[360px] items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="h-10 w-10 shrink-0 rounded-full border-4 border-white shadow-sm ring-1 ring-slate-200"
                    style={{ backgroundColor: color.hex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">Selected colour</p>
                    <p className="truncate text-base font-black uppercase text-slate-950">{color.hex}</p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-extrabold text-slate-700">
                    {color.red}, {color.green}, {color.blue}
                  </p>
                  <p className="text-[10px] font-bold text-slate-400">RGB value</p>
                </div>
              </div>

              <div className="mx-auto mt-5 max-w-[360px]">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-sm font-black text-slate-950">Brightness</p>
                  <p className="text-sm font-black text-blue-600">
                    {brightnessPercent === null ? "—" : `${brightnessPercent}%`}
                  </p>
                </div>
                <div className="grid grid-cols-[20px_minmax(0,1fr)_20px] items-center gap-3">
                  <Sun size={15} className="text-slate-400" aria-hidden="true" />
                  <input
                    aria-label="Brightness"
                    type="range"
                    min="0"
                    max="100"
                    value={brightnessPercent ?? 100}
                    onChange={(event) => handleBrightnessChange(Number(event.target.value))}
                    disabled={savingPower || !lightEnabled}
                    className="mobile-light-range h-10 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                    style={{ accentColor: color.hex, color: color.hex }}
                  />
                  <Sun size={19} className="text-amber-500" aria-hidden="true" />
                </div>
              </div>

              <div className="mx-auto mt-5 max-w-[360px]">
                <p className="mb-3 text-sm font-black text-slate-950">Quick colours</p>
                <div className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {USER_COLOR_PRESETS.map((preset) => {
                    const selected = color.hex.toUpperCase() === preset.hex.toUpperCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => {
                          const presetColor = hexToRgb(preset.hex);
                          if (presetColor) scheduleColorCommand(presetColor);
                        }}
                        disabled={savingPower}
                        aria-label={`Select ${preset.name}`}
                        className={`relative h-12 w-12 shrink-0 rounded-full border-[4px] transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
                          selected
                            ? "border-blue-600 shadow-[0_8px_20px_rgba(37,99,235,0.24)]"
                            : "border-white shadow-sm ring-1 ring-slate-200"
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      >
                        {selected && (
                          <ShieldCheck
                            size={18}
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === "gemini" && (
          <section className="overflow-hidden rounded-[30px] border border-white/80 bg-white shadow-[0_22px_55px_rgba(15,23,42,0.10)]">
            <div className="bg-gradient-to-br from-violet-600 to-blue-700 px-5 py-6 text-white">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.16em] text-white/70">Gemini</p>
                  <h1 className="mt-1 text-2xl font-black">Gemini Assistant</h1>
                  <p className="mt-1 text-xs font-bold text-white/70">{deviceLabel} · {selectedBollard.id}</p>
                </div>
                <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/20 bg-white/10">
                  <Sparkles size={27} aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="p-5">
              {!selectedBollard.geminiEnabled ? (
                <div className="py-10 text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                    <Bot size={30} aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-base font-black text-slate-950">Gemini Access Disabled</p>
                  <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500">
                    AI assistance is currently disabled for this Smart Bollard.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {["Device status", "Light information", "Usage summary", "Troubleshoot"].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setQuestion(suggestion)}
                        className="min-h-10 shrink-0 rounded-full border border-indigo-100 bg-indigo-50 px-3 text-xs font-extrabold text-indigo-700"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>

                  {answer && (
                    <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                      <div className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-[0.12em] text-violet-600">
                        <Bot size={15} aria-hidden="true" /> Gemini
                      </div>
                      <div className="whitespace-pre-wrap">{answer}</div>
                    </div>
                  )}

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-2">
                    <textarea
                      value={question}
                      onChange={(event) => setQuestion(event.target.value)}
                      rows={3}
                      placeholder="Ask Gemini about your device"
                      className="w-full resize-none border-0 bg-transparent px-2 py-2 text-sm leading-6 text-slate-950 outline-none placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => void submitQuestion()}
                      disabled={asking || !question.trim()}
                      className="ml-auto grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-white shadow-sm transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label="Send question to Gemini"
                    >
                      {asking ? <LoaderCircle size={19} className="animate-spin" /> : <Send size={18} />}
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {activeTab === "overview" && (
          <section className="overflow-hidden rounded-[30px] border border-white/80 bg-white shadow-[0_22px_55px_rgba(15,23,42,0.10)]">
            <div className="border-b border-slate-100 px-5 py-5">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-blue-600">Overview</p>
              <div className="mt-1 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-black text-slate-950">{deviceLabel}</h1>
                  <p className="mt-1 truncate text-sm font-bold text-slate-500">{backendName} · {selectedBollard.id}</p>
                </div>
                <span className={`mt-1 inline-flex shrink-0 items-center gap-1.5 text-xs font-black ${isOnline ? "text-emerald-700" : "text-rose-700"}`}>
                  <span className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-rose-500"}`} />
                  {isOnline ? "Online" : "Offline"}
                </span>
              </div>
            </div>

            <div className="px-5">
              <DetailRow label="Bollard ID" value={selectedBollard.id} icon={<Radio size={18} />} />
              <DetailRow label="Raspberry Pi ID" value={selectedBollard.raspberryPiId || "Unavailable"} icon={<Cpu size={18} />} />
              <DetailRow label="Location" value={selectedBollard.location || "Unavailable"} icon={<MapPin size={18} />} />
              <DetailRow label="Light" value={lightEnabled ? "On" : "Off"} icon={<Lightbulb size={18} />} />
              <DetailRow label="Gemini" value={selectedBollard.geminiEnabled ? "Enabled" : "Disabled"} icon={<Sparkles size={18} />} />
              <DetailRow label="Subscription" value={subscriptionText} icon={<ShieldCheck size={18} />} />
              {usageSource && (
                <DetailRow
                  label="AI usage"
                  value={`${usageSource.tokensUsed} tokens · ₹${usageSource.estimatedCost.toFixed(2)}`}
                  icon={<SlidersHorizontal size={18} />}
                />
              )}
              <DetailRow label="Last updated" value={selectedBollard.lastUpdated || "Not reported"} icon={<Clock3 size={18} />} last />
            </div>

            <div className="border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 text-sm font-extrabold text-white"
              >
                {isOnline ? <Wifi size={17} /> : <WifiOff size={17} />}
                Refresh device status
              </button>
            </div>
          </section>
        )}
      </main>

      {message && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[calc(98px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-sm rounded-2xl border border-slate-200 bg-slate-950/95 px-4 py-3 text-center text-xs font-bold text-white shadow-[0_18px_42px_rgba(15,23,42,0.28)] backdrop-blur">
          {message}
        </div>
      )}

      <nav
        className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(10px+env(safe-area-inset-bottom))] min-[390px]:px-4"
        aria-label="User mobile navigation"
      >
        <div className="mx-auto grid w-full max-w-lg grid-cols-3 rounded-[28px] border border-white/60 bg-[#080E20] p-2 shadow-[0_-4px_34px_rgba(15,23,42,0.25)]">
          {(
            [
              ["light", "Light", Lightbulb],
              ["gemini", "Gemini", Bot],
              ["overview", "Overview", SlidersHorizontal],
            ] as const
          ).map(([tab, label, Icon]) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[19px] text-[11px] font-black transition-all ${
                  active ? "bg-white text-blue-600 shadow-lg" : "text-slate-400 active:bg-white/5"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={22} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}