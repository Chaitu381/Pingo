import type { AdminBollardDraft, RGBDraftFields, RGBFieldErrors, SubscriptionDraftFields, SubscriptionFieldErrors } from "../types/admin";
import type { Bollard, RGBColor } from "../types/bollard";
import { getSubscriptionStatus, hexToRgb, rgbToHex } from "./bollard";

export interface RGBValidationResult { errors: RGBFieldErrors; color: RGBColor | null; }
export interface SubscriptionValidationResult {
  errors: SubscriptionFieldErrors;
  subscription: Bollard["subscription"] | null;
}

export const COLOR_PRESETS = [
  { name: "Soft blue", hex: "#4F8DF7" }, { name: "Cool white", hex: "#EAF2FF" },
  { name: "Warm white", hex: "#FFF2D6" }, { name: "Muted teal", hex: "#2E8B78" },
  { name: "Amber", hex: "#D99A2B" }, { name: "Soft red", hex: "#D65C5C" },
  { name: "Violet", hex: "#7C6FE3" }, { name: "Green", hex: "#3E9B68" },
] as const;

const colorToDraft = (color: RGBColor): RGBDraftFields => ({ hex: color.hex.toUpperCase(), red: String(color.red), green: String(color.green), blue: String(color.blue) });
const subscriptionToDraft = (subscription: Bollard["subscription"]): SubscriptionDraftFields => ({
  daysRemaining: subscription.available ? String(subscription.daysRemaining) : "",
  tokensUsed: subscription.available ? String(subscription.tokensUsed) : "",
  costPerToken: subscription.available ? String(subscription.costPerToken) : "",
});

export function createAdminDraft(bollard: Bollard): AdminBollardDraft {
  const color = { ...bollard.color, hex: bollard.color.hex.toUpperCase() };
  return { lightEnabled: bollard.lightEnabled, geminiEnabled: bollard.geminiEnabled, color: colorToDraft(color), lastValidColor: color, subscription: subscriptionToDraft(bollard.subscription) };
}

function validateChannel(value: string, label: "Red" | "Green" | "Blue"): string | undefined {
  if (!/^\d+$/.test(value) || Number(value) > 255) return `${label} must be a whole number from 0 to 255.`;
  return undefined;
}
export function validateRGBDraft(fields: RGBDraftFields): RGBValidationResult {
  const errors: RGBFieldErrors = {};
  const parsedHex = hexToRgb(fields.hex);
  if (!parsedHex) errors.hex = "Enter a valid six-character hexadecimal colour.";
  errors.red = validateChannel(fields.red, "Red"); errors.green = validateChannel(fields.green, "Green"); errors.blue = validateChannel(fields.blue, "Blue");
  if (Object.values(errors).some(Boolean)) return { errors, color: null };
  const red = Number(fields.red), green = Number(fields.green), blue = Number(fields.blue);
  const generatedHex = rgbToHex(red, green, blue);
  if (parsedHex?.hex !== generatedHex) return { errors: { ...errors, hex: "Hex colour must match the RGB values." }, color: null };
  return { errors, color: { hex: generatedHex, red, green, blue } };
}

export function validateSubscriptionDraft(fields: SubscriptionDraftFields): SubscriptionValidationResult {
  const errors: SubscriptionFieldErrors = {};
  const daysRemaining = fields.daysRemaining.trim();
  const tokensUsed = fields.tokensUsed.trim();
  const costPerToken = fields.costPerToken.trim();

  // Some backend list responses do not serialize subscription/usage fields.
  // Treat a completely empty subscription draft as "not supplied" so unrelated
  // admin changes (for example Light/Gemini) are still saveable.
  if (!daysRemaining && !tokensUsed && !costPerToken) {
    return { errors, subscription: null };
  }

  if (!/^\d+$/.test(daysRemaining)) errors.daysRemaining = "Subscription days must be a non-negative whole number.";
  if (!/^\d+$/.test(tokensUsed)) errors.tokensUsed = "Tokens used must be a non-negative whole number.";
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(costPerToken) || !Number.isFinite(Number(costPerToken)) || Number(costPerToken) < 0) {
    errors.costPerToken = "Cost per token must be a non-negative number.";
  }
  if (Object.values(errors).some(Boolean)) return { errors, subscription: null };
  return {
    errors,
    subscription: {
      available: true,
      daysRemaining: Number(daysRemaining),
      tokensUsed: Number(tokensUsed),
      costPerToken: Number(costPerToken),
    },
  };
}

export function calculateExpiryDate(daysRemaining: number, fromDate: Date = new Date()): Date {
  const result = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  result.setDate(result.getDate() + Math.max(0, Math.floor(Number.isFinite(daysRemaining) ? daysRemaining : 0)));
  return result;
}
export const colorFromHexInput = (hex: string): RGBColor | null => hexToRgb(hex);
export function colorFromRGBInputs(red: string, green: string, blue: string): RGBColor | null {
  if (validateChannel(red, "Red") || validateChannel(green, "Green") || validateChannel(blue, "Blue")) return null;
  const r = Number(red), g = Number(green), b = Number(blue); return { hex: rgbToHex(r, g, b), red: r, green: g, blue: b };
}
export function applyColorToDraft(draft: AdminBollardDraft, color: RGBColor): AdminBollardDraft {
  const normalized = { ...color, hex: color.hex.toUpperCase() }; return { ...draft, color: colorToDraft(normalized), lastValidColor: normalized };
}
export function hasUnsavedAdminChanges(saved: Bollard, draft: AdminBollardDraft): boolean {
  const rgb = validateRGBDraft(draft.color);
  const sub = validateSubscriptionDraft(draft.subscription);
  if (!rgb.color) return true;

  const subscriptionChanged = sub.subscription
    ? !saved.subscription.available ||
      saved.subscription.daysRemaining !== sub.subscription.daysRemaining ||
      saved.subscription.tokensUsed !== sub.subscription.tokensUsed ||
      saved.subscription.costPerToken !== sub.subscription.costPerToken
    : false;

  return saved.lightEnabled !== draft.lightEnabled || saved.geminiEnabled !== draft.geminiEnabled ||
    saved.color.hex.toUpperCase() !== rgb.color.hex || saved.color.red !== rgb.color.red || saved.color.green !== rgb.color.green || saved.color.blue !== rgb.color.blue ||
    subscriptionChanged;
}
export const resetAdminDraft = (bollard: Bollard): AdminBollardDraft => createAdminDraft(bollard);
export function countAttentionRequired(bollards: readonly Bollard[]): number {
  return bollards.filter((b) => b.status === "offline" || getSubscriptionStatus(b.subscription.available ? b.subscription.daysRemaining : null) !== "active" || !b.geminiEnabled).length;
}
