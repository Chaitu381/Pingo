import type { RGBColor } from "./bollard";

export interface RGBDraftFields { hex: string; red: string; green: string; blue: string; }
export interface RGBFieldErrors { hex?: string; red?: string; green?: string; blue?: string; }
export interface SubscriptionDraftFields { daysRemaining: string; tokensUsed: string; costPerToken: string; }
export interface SubscriptionFieldErrors { daysRemaining?: string; tokensUsed?: string; costPerToken?: string; }
export interface AdminBollardDraft {
  lightEnabled: boolean;
  geminiEnabled: boolean;
  color: RGBDraftFields;
  lastValidColor: RGBColor;
  subscription: SubscriptionDraftFields;
}
export type SaveState = "saved" | "unsaved" | "saving" | "success" | "error";
