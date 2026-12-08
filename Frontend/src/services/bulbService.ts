import { API_ENDPOINTS } from "../config";
import type { RGBColor } from "../types/bollard";
import { ApiError, apiRequest } from "./apiClient";

export interface BulbStatus {
  online?: boolean;
  isOn?: boolean;
  brightness?: number;
  color?: RGBColor;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unwrap(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload)) return {};
  if (isRecord(payload.data)) return payload.data;
  if (isRecord(payload.status)) return payload.status;
  return payload;
}

function numberInRange(value: unknown, min: number, max: number): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max
    ? Math.round(parsed)
    : undefined;
}

function booleanValue(...values: unknown[]): boolean | undefined {
  for (const value of values) {
    if (typeof value === "boolean") return value;
    if (value === 1 || value === "1") return true;
    if (value === 0 || value === "0") return false;

    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (["true", "on", "enabled", "active"].includes(normalized)) return true;
      if (["false", "off", "disabled", "inactive"].includes(normalized)) return false;
    }
  }
  return undefined;
}

function rgbToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

function normalizeStatus(payload: unknown): BulbStatus {
  const source = unwrap(payload);

  const red = numberInRange(source.r ?? source.red, 0, 255);
  const green = numberInRange(source.g ?? source.green, 0, 255);
  const blue = numberInRange(source.b ?? source.blue, 0, 255);

  const color =
    red !== undefined && green !== undefined && blue !== undefined
      ? { red, green, blue, hex: rgbToHex(red, green, blue) }
      : undefined;

  return {
    online: booleanValue(source.online, source.is_online, source.connected),
    isOn: booleanValue(
      source.is_on,
      source.light_on,
      source.power,
      source.state,
      source.light_state,
      source.enabled,
      source.reported_light_on,
    ),
    brightness: numberInRange(
      source.brightness ?? source.reported_brightness,
      0,
      255,
    ),
    color,
  };
}

function deviceError(error: unknown, action: string): Error {
  if (!(error instanceof ApiError)) {
    return error instanceof Error ? error : new Error(`Unable to ${action}.`);
  }

  if (error.status === 401) {
    return new Error(
      `The device API rejected authentication while trying to ${action}. Keep the endpoint protected and verify that it uses the same authenticated /api request path as login.`,
    );
  }
  if (error.status === 403) {
    return new Error(`You do not have permission to ${action}.`);
  }
  if (error.status === 0) {
    return new Error("The Smart Bollard backend/device is unreachable.");
  }

  return error;
}

export async function setBulbPower(enabled: boolean): Promise<void> {
  try {
    await apiRequest<unknown>(
      enabled ? API_ENDPOINTS.bulbOn : API_ENDPOINTS.bulbOff,
      { method: "POST" },
    );
  } catch (error) {
    throw deviceError(error, enabled ? "turn the light on" : "turn the light off");
  }
}

export async function setBulbRgb(color: RGBColor): Promise<void> {
  try {
    await apiRequest<unknown>(API_ENDPOINTS.bulbRgb, {
      method: "POST",
      body: JSON.stringify({
        r: Math.max(0, Math.min(255, Math.round(color.red))),
        g: Math.max(0, Math.min(255, Math.round(color.green))),
        b: Math.max(0, Math.min(255, Math.round(color.blue))),
      }),
    });
  } catch (error) {
    throw deviceError(error, "change the RGB colour");
  }
}

export async function setBulbBrightness(percent: number): Promise<number> {
  const boundedPercent = Math.max(0, Math.min(100, Math.round(percent)));
  const brightness = Math.round((boundedPercent / 100) * 255);

  try {
    await apiRequest<unknown>(API_ENDPOINTS.bulbBrightness, {
      method: "POST",
      body: JSON.stringify({ brightness }),
    });
    return brightness;
  } catch (error) {
    throw deviceError(error, "change the brightness");
  }
}

export async function getBulbStatus(): Promise<BulbStatus> {
  try {
    const payload = await apiRequest<unknown>(API_ENDPOINTS.bulbStatus);
    return normalizeStatus(payload);
  } catch (error) {
    throw deviceError(error, "read the physical bulb status");
  }
}
