import type { Bollard, RGBColor, SubscriptionStatus } from "../types/bollard";


export const USER_COLOR_PRESETS = [
  { name: "Warm White", hex: "#FFF2D6" },
  { name: "Cool White", hex: "#EAF2FF" },
  { name: "Red", hex: "#EF4444" },
  { name: "Orange", hex: "#F97316" },
  { name: "Yellow", hex: "#FACC15" },
  { name: "Green", hex: "#22C55E" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Purple", hex: "#8B5CF6" },
  { name: "Pink", hex: "#EC4899" },
] as const;

function clampNumber(value: number, minimum: number, maximum?: number): number {
  const finiteValue = Number.isFinite(value) ? value : minimum;
  const lowerBounded = Math.max(minimum, finiteValue);
  return maximum === undefined ? lowerBounded : Math.min(maximum, lowerBounded);
}

function safeString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getSubscriptionStatus(daysRemaining: number | null | undefined): SubscriptionStatus {
  if (daysRemaining === null || daysRemaining === undefined || !Number.isFinite(daysRemaining)) return "unavailable";
  if (daysRemaining > 30) return "active";
  if (daysRemaining > 0) return "expiring-soon";
  return "expired";
}

export function calculateEstimatedCost(tokensUsed: number, costPerToken: number): number {
  return clampNumber(tokensUsed, 0) * clampNumber(costPerToken, 0);
}

export function rgbToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) => Math.round(clampNumber(value, 0, 255)).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

export function hexToRgb(hex: string): RGBColor | null {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);

  return { hex: `#${normalized.toUpperCase()}`, red, green, blue };
}

export function normalizeBollard(value: unknown): Bollard {
  const source = isRecord(value) ? value : {};
  const rawColor = isRecord(source.color) ? source.color : {};
  const rawSubscription = isRecord(source.subscription) ? source.subscription : {};

  const red = Math.round(clampNumber(typeof rawColor.red === "number" ? rawColor.red : 100, 0, 255));
  const green = Math.round(clampNumber(typeof rawColor.green === "number" ? rawColor.green : 116, 0, 255));
  const blue = Math.round(clampNumber(typeof rawColor.blue === "number" ? rawColor.blue : 139, 0, 255));
  const parsedHex = typeof rawColor.hex === "string" ? hexToRgb(rawColor.hex) : null;
  const color = parsedHex && parsedHex.red === red && parsedHex.green === green && parsedHex.blue === blue
    ? parsedHex
    : { hex: rgbToHex(red, green, blue), red, green, blue };

  return {
    id: safeString(source.id, "Unassigned_Bollard"),
    backendId: safeString(source.backendId, safeString(source.id, "Unassigned_Bollard")),
    raspberryPiId: safeString(source.raspberryPiId, "Unassigned Raspberry Pi"),
    name: safeString(source.name, "Smart Bollard"),
    location: safeString(source.location, "Assigned location"),
    status: source.status === "online" ? "online" : "offline",
    lightEnabled: source.lightEnabled === true,
    reportedLightEnabled: source.reportedLightEnabled === true,
    geminiEnabled: source.geminiEnabled === true,
    color,
    reportedColor: isRecord(source.reportedColor) ? normalizeBollard({ ...source, color: source.reportedColor, reportedColor: undefined }).color : color,
    commandVersion: typeof source.commandVersion === "number" ? source.commandVersion : 0,
    brightness: typeof source.brightness === "number" ? clampNumber(source.brightness, 0, 255) : null,
    reportedBrightness: typeof source.reportedBrightness === "number" ? clampNumber(source.reportedBrightness, 0, 255) : null,
    subscription: {
      available:
        typeof rawSubscription.daysRemaining === "number" &&
        typeof rawSubscription.tokensUsed === "number" &&
        typeof rawSubscription.costPerToken === "number",
      daysRemaining: clampNumber(
        typeof rawSubscription.daysRemaining === "number" ? rawSubscription.daysRemaining : 0,
        0,
      ),
      tokensUsed: clampNumber(
        typeof rawSubscription.tokensUsed === "number" ? rawSubscription.tokensUsed : 0,
        0,
      ),
      costPerToken: clampNumber(
        typeof rawSubscription.costPerToken === "number" ? rawSubscription.costPerToken : 20,
        0,
      ),
    },
    lastUpdated: safeString(source.lastUpdated, "Not yet connected"),
  };
}

export function isValidBollard(value: unknown): value is Bollard {
  if (!isRecord(value) || !isRecord(value.color) || !isRecord(value.subscription)) return false;
  const normalized = normalizeBollard(value);
  return (
    normalized.id !== "Unassigned_Bollard" &&
    normalized.raspberryPiId !== "Unassigned Raspberry Pi" &&
    typeof value.name === "string" && value.name.trim().length > 0 &&
    typeof value.location === "string" && value.location.trim().length > 0 &&
    (value.status === "online" || value.status === "offline") &&
    typeof value.lightEnabled === "boolean" &&
    typeof value.geminiEnabled === "boolean" &&
    typeof value.lastUpdated === "string" && value.lastUpdated.trim().length > 0
  );
}
