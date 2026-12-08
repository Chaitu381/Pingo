import { API_ENDPOINTS } from "../config";
import type {
  AuthSession,
  LoginCredentials,
  LoginResult,
  RegisteredUser,
  RegistrationInput,
  RegistrationResult,
  UserRole,
} from "../types/auth";
import {
  STORAGE_KEYS,
  readStoredValue,
  removeStoredValue,
  writeStoredValue,
} from "../utils/storage";
import { apiRequest } from "./apiClient";

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function roleFromPayload(
  payload: Record<string, unknown>,
): UserRole {
  const user = isRecord(payload.user)
    ? payload.user
    : payload;

  const rawRole = String(
    user.role ??
      user.user_type ??
      user.account_type ??
      "",
  ).toLowerCase();

  return rawRole === "admin" ||
    user.is_staff === true ||
    user.is_superuser === true
    ? "admin"
    : "user";
}

function stringValue(
  ...values: unknown[]
): string | undefined {
  for (const value of values) {
    if (
      typeof value === "string" &&
      value.trim().length > 0
    ) {
      return value.trim();
    }

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return String(value);
    }
  }

  return undefined;
}

export function isAuthSession(
  value: unknown,
): value is AuthSession {
  return (
    isRecord(value) &&
    value.isAuthenticated === true &&
    (value.role === "user" ||
      value.role === "admin") &&
    typeof value.email === "string" &&
    value.email.trim().length > 0
  );
}

export function createStableId(
  prefix = "id",
): string {
  return typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`;
}

export function getSession(): AuthSession | null {
  const stored = readStoredValue(
    STORAGE_KEYS.authSession,
  );

  if (!isAuthSession(stored)) {
    if (stored !== null) {
      removeStoredValue(
        STORAGE_KEYS.authSession,
      );
    }

    return null;
  }

  return stored;
}

export function saveSession(
  session: AuthSession,
): boolean {
  return writeStoredValue(
    STORAGE_KEYS.authSession,
    session,
  );
}

export function clearSession(): boolean {
  return removeStoredValue(
    STORAGE_KEYS.authSession,
  );
}

export async function getCurrentBackendSession(): Promise<AuthSession> {
  const payload = await apiRequest<unknown>(API_ENDPOINTS.me);

  if (!isRecord(payload)) {
    throw new Error("The backend returned an invalid current-user response.");
  }

  const user = isRecord(payload.user) ? payload.user : payload;
  const email = stringValue(user.email, payload.email);

  if (!email) {
    throw new Error("The backend current-user response did not include an email address.");
  }

  return {
    isAuthenticated: true,
    role: roleFromPayload(payload),
    email,
    userId: stringValue(user.id, user.user_id, payload.user_id),
  };
}

export async function verifyAndSaveBackendSession(): Promise<AuthSession> {
  const session = await getCurrentBackendSession();

  if (!saveSession(session)) {
    throw new Error("The browser could not save the verified user session.");
  }

  return session;
}

export async function login(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  try {
    const normalizedEmail = credentials.email.trim().toLowerCase();

    await apiRequest<unknown>(API_ENDPOINTS.login, {
      method: "POST",
      body: JSON.stringify({
        email: normalizedEmail,
        password: credentials.password,
      }),
    });

    // A localStorage flag is not proof of authentication. Only create the UI
    // session after Django confirms the authenticated identity via /auth/me/.
    const session = await verifyAndSaveBackendSession();

    return {
      success: true,
      session,
    };
  } catch (error) {
    clearSession();
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Login failed.",
    };
  }
}

export async function register(
  input: RegistrationInput,
): Promise<RegistrationResult> {
  try {
    const normalizedEmail = input.email
      .trim()
      .toLowerCase();

    const payload = await apiRequest<unknown>(
      API_ENDPOINTS.register,
      {
        method: "POST",
        body: JSON.stringify({
          email: normalizedEmail,
          password: input.password,
          confirm_password:
            input.confirmPassword,
          assignments: input.assignments.map(
            (item) => ({
              bollard_id:
                item.bollardId.trim(),
              raspberrypi_id:
                item.raspberryPiId.trim(),
            }),
          ),
        }),
      },
    );

    if (!isRecord(payload)) {
      return {
        success: false,
        error:
          "The backend returned an invalid registration response.",
      };
    }

    const userPayload = isRecord(payload.user)
      ? payload.user
      : payload;

    const user: RegisteredUser = {
      id: stringValue(
        userPayload.id,
        userPayload.user_id,
      ),
      email:
        stringValue(userPayload.email) ??
        normalizedEmail,
      role: roleFromPayload(payload),
      bollards: input.assignments,
    };

    return {
      success: true,
      user,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Registration failed.",
    };
  }
}

export async function logout(): Promise<void> {
  try {
    await apiRequest(
      API_ENDPOINTS.logout,
      {
        method: "POST",
      },
    );
  } finally {
    clearSession();
  }
}