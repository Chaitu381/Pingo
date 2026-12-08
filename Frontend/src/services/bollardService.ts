import { API_ENDPOINTS } from "../config";
import type { AdminBollardDraft } from "../types/admin";
import type { Bollard, RGBColor } from "../types/bollard";
import { validateRGBDraft, validateSubscriptionDraft } from "../utils/admin";
import { apiRequest } from "./apiClient";
import {
  getBulbStatus,
  setBulbBrightness,
  setBulbPower,
  setBulbRgb,
  type BulbStatus,
} from "./bulbService";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(
  record: Record<string, unknown>,
  keys: string[],
  fallback = "",
): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return fallback;
}

function firstBoolean(
  record: Record<string, unknown>,
  keys: string[],
  fallback = false,
): boolean {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "boolean") return value;
    if (value === 1 || value === "1") return true;
    if (value === 0 || value === "0") return false;

    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (["true", "on", "enabled", "active"].includes(normalized)) return true;
      if (["false", "off", "disabled", "inactive"].includes(normalized)) return false;
    }
  }
  return fallback;
}

function optionalNumber(
  record: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const raw = record[key];
    if (raw === null || raw === undefined || raw === "") continue;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function firstNumber(
  record: Record<string, unknown>,
  keys: string[],
  fallback = 0,
): number {
  return optionalNumber(record, keys) ?? fallback;
}

function normalizeHex(value: string, fallback = "#FFFFFF"): string {
  const candidate = value.trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(candidate) ? candidate : fallback;
}

function rgbFromHex(value: string): RGBColor {
  const hex = normalizeHex(value);
  return {
    hex,
    red: Number.parseInt(hex.slice(1, 3), 16),
    green: Number.parseInt(hex.slice(3, 5), 16),
    blue: Number.parseInt(hex.slice(5, 7), 16),
  };
}

function colorFromRecord(record: Record<string, unknown>): RGBColor {
  const nested = isRecord(record.color)
    ? record.color
    : isRecord(record.rgb)
      ? record.rgb
      : {};

  const hex = normalizeHex(
    firstString(
      nested,
      ["hex", "hex_color", "color_hex"],
      firstString(
        record,
        ["desired_rgb", "color_hex", "hex_color", "current_color"],
        "#FFFFFF",
      ),
    ),
  );

  const parsed = rgbFromHex(hex);

  return {
    hex,
    red: firstNumber(nested, ["red", "r"], firstNumber(record, ["red", "r"], parsed.red)),
    green: firstNumber(nested, ["green", "g"], firstNumber(record, ["green", "g"], parsed.green)),
    blue: firstNumber(nested, ["blue", "b"], firstNumber(record, ["blue", "b"], parsed.blue)),
  };
}

function sameColor(left: RGBColor, right: RGBColor): boolean {
  return (
    left.hex.toUpperCase() === right.hex.toUpperCase() &&
    left.red === right.red &&
    left.green === right.green &&
    left.blue === right.blue
  );
}

function normalizeBollard(value: unknown): Bollard | null {
  if (!isRecord(value)) return null;

  const source = isRecord(value.bollard)
    ? value.bollard
    : isRecord(value.data)
      ? value.data
      : value;

  // The human-readable bollard_id is the command URL identifier in the
  // project-provided backend contract. Keep the database PK separately.
  const id = firstString(source, ["bollard_id", "identifier", "device_id", "id"]);
  if (!id) return null;

  const backendId = firstString(source, ["id", "pk"], id);
  const subscription = isRecord(source.subscription) ? source.subscription : {};

  const desiredColorHex = normalizeHex(
    firstString(source, ["desired_rgb", "color_hex", "current_color"], "#FFFFFF"),
  );
  const reportedColorHex = normalizeHex(
    firstString(source, ["reported_rgb", "actual_rgb", "device_rgb"], desiredColorHex),
    desiredColorHex,
  );

  const desiredColor = firstString(source, ["desired_rgb", "color_hex", "current_color"])
    ? rgbFromHex(desiredColorHex)
    : colorFromRecord(source);

  const rawStatus = firstString(
    source,
    ["status", "connection_status", "device_status"],
    "offline",
  ).toLowerCase();
  const online =
    rawStatus === "online" ||
    rawStatus === "active" ||
    firstBoolean(source, ["is_online", "online", "is_active"], false);

  const subscriptionDays =
    optionalNumber(subscription, ["days_remaining", "daysRemaining"]) ??
    optionalNumber(source, ["subscription_days_remaining", "days_remaining"]);
  const tokensUsed =
    optionalNumber(subscription, ["tokens_used", "tokensUsed"]) ??
    optionalNumber(source, ["tokens_used"]);
  const costPerToken =
    optionalNumber(subscription, ["cost_per_token", "costPerToken"]) ??
    optionalNumber(source, ["cost_per_token"]);
  const subscriptionAvailable =
    subscriptionDays !== undefined &&
    tokensUsed !== undefined &&
    costPerToken !== undefined;

  const brightness = optionalNumber(source, ["desired_brightness", "brightness"]);
  const reportedBrightness = optionalNumber(source, ["reported_brightness", "actual_brightness"]);

  return {
    id,
    backendId,
    raspberryPiId: firstString(
      source,
      ["raspberrypi_id", "raspberry_pi_id", "raspberryPiId", "device_id"],
      "Not provided",
    ),
    name: firstString(source, ["name", "bollard_name", "display_name"], id),
    location: firstString(source, ["location", "address", "site"], "Not provided"),
    status: online ? "online" : "offline",
    lightEnabled: firstBoolean(
      source,
      ["desired_light_on", "light_enabled", "light_on", "is_light_on", "lightEnabled"],
      false,
    ),
    reportedLightEnabled: firstBoolean(
      source,
      ["reported_light_on", "actual_light_on", "device_light_on"],
      false,
    ),
    geminiEnabled: firstBoolean(
      source,
      ["gemini_enabled", "ai_enabled", "gemini_access", "geminiEnabled", "has_gemini_access"],
      false,
    ),
    color: desiredColor,
    reportedColor: rgbFromHex(reportedColorHex),
    brightness:
      brightness !== undefined ? Math.max(0, Math.min(255, Math.round(brightness))) : null,
    reportedBrightness:
      reportedBrightness !== undefined
        ? Math.max(0, Math.min(255, Math.round(reportedBrightness)))
        : null,
    commandVersion: firstNumber(source, ["command_version", "version"], 0),
    subscription: {
      available: subscriptionAvailable,
      daysRemaining: Math.max(0, subscriptionDays ?? 0),
      tokensUsed: Math.max(0, tokensUsed ?? 0),
      costPerToken: Math.max(0, costPerToken ?? 0),
    },
    lastUpdated: firstString(
      source,
      ["last_reported_at", "last_updated", "updated_at", "last_seen", "last_heartbeat"],
      "Not reported",
    ),
  };
}

function extractList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];

  for (const key of ["results", "bollards", "data", "items"]) {
    if (Array.isArray(payload[key])) return payload[key] as unknown[];
  }
  return [];
}

function normalizeSingleBollard(payload: unknown): Bollard | null {
  if (isRecord(payload)) {
    if (isRecord(payload.bollard)) return normalizeBollard(payload.bollard);
    if (isRecord(payload.data)) return normalizeBollard(payload.data);
  }
  return normalizeBollard(payload);
}

function mergePhysicalStatus(bollard: Bollard, status: BulbStatus): Bollard {
  return {
    ...bollard,
    status: status.online === undefined ? bollard.status : status.online ? "online" : "offline",
    reportedLightEnabled:
      status.isOn === undefined ? bollard.reportedLightEnabled : status.isOn,
    reportedColor: status.color ?? bollard.reportedColor,
    reportedBrightness:
      status.brightness === undefined ? bollard.reportedBrightness : status.brightness,
  };
}

export async function getBollardsForCurrentUser(): Promise<Bollard[]> {
  const payload = await apiRequest<unknown>(API_ENDPOINTS.bollards);
  return extractList(payload)
    .map(normalizeBollard)
    .filter((item): item is Bollard => item !== null);
}

export async function getAllBollards(): Promise<Bollard[]> {
  return getBollardsForCurrentUser();
}

async function fetchConfirmedBollard(bollardId: string): Promise<Bollard> {
  const bollards = await getBollardsForCurrentUser();
  const bollard = bollards.find((item) => item.id === bollardId);

  if (!bollard) {
    throw new Error(
      "The backend update request completed, but the bollard could not be read back from the database.",
    );
  }

  return bollard;
}

export async function getBollardStatus(bollardId: string): Promise<Bollard> {
  const payload = await apiRequest<unknown>(API_ENDPOINTS.status(bollardId));
  const bollard = normalizeSingleBollard(payload);

  if (!bollard) {
    throw new Error("The backend returned an invalid bollard status response.");
  }

  // The physical endpoint is intentionally read as well. This is what makes
  // the mobile/desktop status reflect the real bulb instead of React state.
  const physical = await getBulbStatus();
  return mergePhysicalStatus(bollard, physical);
}

const bollardCommandQueues = new Map<string, Promise<void>>();

function waitForDevice(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function commandAndConfirmBulbPower(enabled: boolean) {
  await setBulbPower(enabled);
  let physical = await getBulbStatus();

  if (physical.isOn !== undefined && physical.isOn !== enabled) {
    // Network lighting controllers can acknowledge the HTTP request before the
    // relay/state report has settled. Retry one idempotent command, then verify.
    await waitForDevice(180);
    await setBulbPower(enabled);
    await waitForDevice(180);
    physical = await getBulbStatus();
  }

  if (physical.isOn !== undefined && physical.isOn !== enabled) {
    throw new Error(
      `The Smart Bollard still reports the light as ${physical.isOn ? "ON" : "OFF"} after the ${enabled ? "ON" : "OFF"} command was retried.`,
    );
  }

  return physical;
}

function enqueueBollardCommand<T>(
  bollardId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = bollardCommandQueues.get(bollardId) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(operation);
  const settled = result.then(() => undefined, () => undefined);
  bollardCommandQueues.set(bollardId, settled);
  void settled.finally(() => {
    if (bollardCommandQueues.get(bollardId) === settled) {
      bollardCommandQueues.delete(bollardId);
    }
  });
  return result;
}

async function persistLightState(
  bollard: Bollard,
  lightEnabled: boolean,
): Promise<void> {
  await apiRequest<unknown>(API_ENDPOINTS.light(bollard.id), {
    method: "POST",
    body: JSON.stringify({
      light_on: lightEnabled,
    }),
  });
}

async function persistColorState(
  bollard: Bollard,
  color: RGBColor,
): Promise<void> {
  await apiRequest<unknown>(API_ENDPOINTS.color(bollard.id), {
    method: "POST",
    body: JSON.stringify({
      rgb: color.hex.toUpperCase(),
    }),
  });
}

export async function updateLight(
  bollard: Bollard,
  updates: Pick<Bollard, "lightEnabled" | "color">,
): Promise<Bollard> {
  return enqueueBollardCommand(bollard.id, async () => {
    // The physical command must never be blocked by a persistence failure.
    // Send both operations together so OFF always reaches /device/bulb/off/.
    const [persistenceResult, physicalCommandResult] = await Promise.allSettled([
      persistLightState(bollard, updates.lightEnabled),
      commandAndConfirmBulbPower(updates.lightEnabled),
    ]);

    if (physicalCommandResult.status === "rejected") {
      throw physicalCommandResult.reason;
    }

    const physical = physicalCommandResult.value;

    if (persistenceResult.status === "rejected") {
      throw new Error(
        `The physical light command was sent, but Django did not persist light_on=${updates.lightEnabled}. Check the Bollard light serializer/view contract.`,
      );
    }

    const confirmed = await fetchConfirmedBollard(bollard.id);

    if (confirmed.lightEnabled !== updates.lightEnabled) {
      throw new Error(
        "Django accepted the light request but did not read back the requested desired light state.",
      );
    }

    return mergePhysicalStatus(confirmed, physical);
  });
}

export async function updateColor(
  bollard: Bollard,
  color: RGBColor,
): Promise<Bollard> {
  return enqueueBollardCommand(bollard.id, async () => {
    const requestedColor = rgbFromHex(color.hex);

    const [persistenceResult, physicalCommandResult] = await Promise.allSettled([
      persistColorState(bollard, requestedColor),
      setBulbRgb(requestedColor),
    ]);

    if (physicalCommandResult.status === "rejected") {
      throw physicalCommandResult.reason;
    }
    if (persistenceResult.status === "rejected") {
      throw new Error(
        "The physical RGB command was sent, but Django did not persist rgb. Check the Bollard colour serializer/view contract.",
      );
    }

    const [confirmed, physical] = await Promise.all([
      fetchConfirmedBollard(bollard.id),
      getBulbStatus(),
    ]);

    if (confirmed.color.hex.toUpperCase() !== requestedColor.hex.toUpperCase()) {
      throw new Error(
        "Django accepted the colour request but did not read back the requested desired colour.",
      );
    }

    return mergePhysicalStatus(confirmed, physical);
  });
}

export async function updateBrightness(
  bollard: Bollard,
  percent: number,
): Promise<Bollard> {
  return enqueueBollardCommand(bollard.id, async () => {
    const requestedBrightness = await setBulbBrightness(percent);
    const physical = await getBulbStatus();

    return mergePhysicalStatus(
      {
        ...bollard,
        brightness: requestedBrightness,
      },
      physical,
    );
  });
}

export async function updateGeminiAccess(
  bollard: Bollard,
  enabled: boolean,
): Promise<Bollard> {
  await apiRequest<unknown>(API_ENDPOINTS.adminBollard(bollard.id), {
    method: "PATCH",
    body: JSON.stringify({ gemini_enabled: enabled }),
  });

  const confirmed = await fetchConfirmedBollard(bollard.id);
  if (confirmed.geminiEnabled !== enabled) {
    throw new Error(
      "Django accepted the Gemini access request but did not read back the requested state.",
    );
  }

  return confirmed;
}

export async function updateAdminBollard(
  bollard: Bollard,
  draft: AdminBollardDraft,
): Promise<Bollard> {
  const colorResult = validateRGBDraft(draft.color);
  const subscriptionResult = validateSubscriptionDraft(draft.subscription);

  if (!colorResult.color) {
    throw new Error("The configuration contains an invalid colour value.");
  }

  const lightChanged = bollard.lightEnabled !== draft.lightEnabled;
  const colorChanged = !sameColor(bollard.color, colorResult.color);
  const geminiChanged = bollard.geminiEnabled !== draft.geminiEnabled;
  const subscriptionChanged = subscriptionResult.subscription
    ? !bollard.subscription.available ||
      bollard.subscription.daysRemaining !== subscriptionResult.subscription.daysRemaining ||
      bollard.subscription.tokensUsed !== subscriptionResult.subscription.tokensUsed ||
      bollard.subscription.costPerToken !== subscriptionResult.subscription.costPerToken
    : false;

  // Only send the commands that actually changed. A subscription-only edit must
  // not turn the lamp on/off again or resend RGB to the physical device.
  if (lightChanged) {
    const [persisted, commanded] = await Promise.allSettled([
      persistLightState(bollard, draft.lightEnabled),
      commandAndConfirmBulbPower(draft.lightEnabled),
    ]);
    if (commanded.status === "rejected") throw commanded.reason;
    if (persisted.status === "rejected") {
      throw new Error("The physical light command was sent, but Django did not persist light_on.");
    }
  }

  if (colorChanged) {
    const [persisted, commanded] = await Promise.allSettled([
      persistColorState(bollard, colorResult.color),
      setBulbRgb(colorResult.color),
    ]);
    if (commanded.status === "rejected") throw commanded.reason;
    if (persisted.status === "rejected") {
      throw new Error("The physical RGB command was sent, but Django did not persist rgb.");
    }
  }

  if (geminiChanged || subscriptionChanged) {
    const metadataPatch: Record<string, boolean | number> = {};

    if (geminiChanged) {
      metadataPatch.gemini_enabled = draft.geminiEnabled;
    }

    if (subscriptionChanged && subscriptionResult.subscription) {
      metadataPatch.subscription_days_remaining = subscriptionResult.subscription.daysRemaining;
      metadataPatch.tokens_used = subscriptionResult.subscription.tokensUsed;
      metadataPatch.cost_per_token = subscriptionResult.subscription.costPerToken;
    }

    // Use the generic Bollard detail PATCH that is already represented in this
    // project. The removed dedicated /subscription/ route was returning 404.
    await apiRequest<unknown>(API_ENDPOINTS.adminBollard(bollard.id), {
      method: "PATCH",
      body: JSON.stringify(metadataPatch),
    });
  }

  const [confirmed, physical] = await Promise.all([
    fetchConfirmedBollard(bollard.id),
    lightChanged || colorChanged ? getBulbStatus() : Promise.resolve(null),
  ]);
  const merged = physical ? mergePhysicalStatus(confirmed, physical) : confirmed;

  const subscriptionMatches = !subscriptionChanged || (
    subscriptionResult.subscription !== null &&
    merged.subscription.available &&
    merged.subscription.daysRemaining === subscriptionResult.subscription.daysRemaining &&
    merged.subscription.tokensUsed === subscriptionResult.subscription.tokensUsed &&
    merged.subscription.costPerToken === subscriptionResult.subscription.costPerToken
  );

  if (
    (lightChanged && merged.lightEnabled !== draft.lightEnabled) ||
    (geminiChanged && merged.geminiEnabled !== draft.geminiEnabled) ||
    (colorChanged && !sameColor(merged.color, colorResult.color)) ||
    !subscriptionMatches
  ) {
    throw new Error(
      "The backend did not persist every requested admin change. The frontend has been restored to the values currently stored in the database.",
    );
  }

  return merged;
}
