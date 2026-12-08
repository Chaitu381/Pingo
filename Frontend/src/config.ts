const normalizeBaseUrl = (value: string): string =>
  value.trim().replace(/\/+$/, "");

const configuredApiBaseUrl = normalizeBaseUrl(
  import.meta.env.VITE_API_BASE_URL ?? "",
);

/**
 * Use a same-origin API path in local development so authenticated cookies are
 * sent to Vite and forwarded to Django by the development proxy.
 *
 * Local development:
 *   VITE_API_BASE_URL=/api
 *
 * Production should normally expose the API under the same trusted origin,
 * for example https://app.example.com/api.
 */
export const API_BASE_URL = configuredApiBaseUrl || "/api";

function encodeBollardId(bollardId: string): string {
  return encodeURIComponent(bollardId.trim());
}

export const API_ENDPOINTS = {
  login: "/auth/login/",
  register: "/auth/register/",
  refresh: "/auth/refresh/",
  logout: "/auth/logout/",
  me: "/auth/me/",

  bollards: "/bollards/",
  adminBollard: (bollardId: string) =>
    `/bollards/${encodeBollardId(bollardId)}/`,
  light: (bollardId: string) =>
    `/bollards/${encodeBollardId(bollardId)}/light/`,
  color: (bollardId: string) =>
    `/bollards/${encodeBollardId(bollardId)}/color/`,
  status: (bollardId: string) =>
    `/bollards/${encodeBollardId(bollardId)}/status/`,
  // Real physical Smart Bollard bulb endpoints. These deliberately use the
  // same /api client instead of a direct LAN-IP fetch so authentication is
  // consistent with login/me/bollard requests.
  bulbOn: "/device/bulb/on/",
  bulbOff: "/device/bulb/off/",
  bulbRgb: "/device/bulb/rgb/",
  bulbBrightness: "/device/bulb/brightness/",
  bulbStatus: "/device/bulb/status/",

  aiAsk: "/ai/ask/",
  aiDeviceAsk: "/ai/device/ask/",
  aiUsage: "/ai/usage/",
  invoices: "/billing/invoices/",
} as const;

export type ApiEndpointKey = keyof typeof API_ENDPOINTS;
