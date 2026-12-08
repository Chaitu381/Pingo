export const STORAGE_KEYS = {
  authSession: "arcot_auth_session",
} as const;

function getStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStoredValue(key: string): unknown {
  const storage = getStorage();
  if (!storage) {
    return null;
  }

  try {
    const rawValue = storage.getItem(key);
    return rawValue === null ? null : JSON.parse(rawValue);
  } catch {
    return null;
  }
}

export function readStoredValueOr<T>(
  key: string,
  fallback: T,
  validator: (value: unknown) => value is T,
): T {
  const value = readStoredValue(key);
  return validator(value) ? value : fallback;
}

export function writeStoredValue(key: string, value: unknown): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStoredValue(key: string): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }

  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
