export type BollardConnectionStatus = "online" | "offline";

export type SubscriptionStatus = "active" | "expiring-soon" | "expired" | "unavailable";

export interface RGBColor {
  hex: string;
  red: number;
  green: number;
  blue: number;
}

export interface BollardSubscription {
  /** False when the backend did not serialize authoritative subscription/usage data. */
  available: boolean;
  daysRemaining: number;
  tokensUsed: number;
  costPerToken: number;
}

export interface Bollard {
  /** Human-readable bollard identifier, for example BLD-002. */
  id: string;
  /** Django database primary key returned for reference only. API command URLs use `id` (for example BLD-002). */
  backendId: string;
  raspberryPiId: string;
  name: string;
  location: string;
  status: BollardConnectionStatus;
  /** Desired command state stored by Django. */
  lightEnabled: boolean;
  /** Last state reported by the physical device. */
  reportedLightEnabled: boolean;
  geminiEnabled: boolean;
  /** Desired RGB command stored by Django. */
  color: RGBColor;
  /** Last RGB value reported by the physical device. */
  reportedColor: RGBColor;
  /** Device brightness in the physical 0-255 range when reported. */
  brightness: number | null;
  reportedBrightness: number | null;
  commandVersion: number;
  subscription: BollardSubscription;
  lastUpdated: string;
}
