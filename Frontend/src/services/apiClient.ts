import { API_BASE_URL } from "../config";

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function valueToMessage(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }

  if (Array.isArray(value) && value.length > 0) {
    return value.map(String).join(" ");
  }

  return undefined;
}

function extractMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim().length > 0) {
    if (/^\s*<(?:!doctype|html)/i.test(payload)) return fallback + " Check the API proxy and Django routes.";
    return payload.trim();
  }

  if (!isRecord(payload)) return fallback;

  for (const key of ["detail", "message", "error", "non_field_errors"]) {
    const message = valueToMessage(payload[key]);
    if (message) return message;
  }

  for (const [field, value] of Object.entries(payload)) {
    const message = valueToMessage(value);
    if (message) return `${field}: ${message}`;

    if (isRecord(value)) {
      for (const [nestedField, nestedValue] of Object.entries(value)) {
        const nestedMessage = valueToMessage(nestedValue);
        if (nestedMessage) return `${field}.${nestedField}: ${nestedMessage}`;
      }
    }
  }

  return fallback;
}

async function parseResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return null;

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => null);
  }

  return response.text().catch(() => "");
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;

  const prefix = `${encodeURIComponent(name)}=`;
  const item = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return item ? decodeURIComponent(item.slice(prefix.length)) : undefined;
}

function isUnsafeMethod(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS", "TRACE"].includes(method.toUpperCase());
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();

  headers.set("Accept", "application/json");

  if (init.body !== undefined && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  // Django commonly uses a readable `csrftoken` cookie with session auth.
  // If it exists, include it for state-changing requests. If the backend uses
  // cookie JWTs or another auth scheme, this harmlessly stays absent.
  if (isUnsafeMethod(method) && !headers.has("X-CSRFToken")) {
    const csrfToken = readCookie("csrftoken");
    if (csrfToken) headers.set("X-CSRFToken", csrfToken);
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      method,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError(
      "Cannot reach the backend. Confirm that Django is running and the Vite /api proxy points to the current backend IP.",
      0,
    );
  }

  const payload = await parseResponse(response);

  if (!response.ok) {
    // Do not clear the whole local session merely because one device-specific
    // request returned 401. The caller decides whether the backend session is
    // actually invalid (for example after /auth/me/ fails).
    throw new ApiError(
      extractMessage(payload, `Request failed with status ${response.status}.`),
      response.status,
      payload,
    );
  }

  if (typeof payload === "string" && /^\s*<(?:!doctype|html)/i.test(payload)) {
    throw new ApiError("API returned an HTML page. Check the API proxy and Django routes.", response.status);
  }
  return payload as T;
}
