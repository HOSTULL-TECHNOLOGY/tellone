"use client";

import { readPref } from "./prefs";

/**
 * The TBH One API (Laravel, same domain): https://tbhone.com/api/v1/…
 * Local development: run the API with `php artisan serve` and start Next with API_DEV_PROXY=http://127.0.0.1:8000
 * (next.config.ts forwards /api/v1 there), or point NEXT_PUBLIC_API_BASE at another API.
 */
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "/api/v1").replace(/\/$/, "");

/** localStorage key holding the session (token + user). Read here so every request can carry the token. */
export const SESSION_KEY = "tbh-auth";
export const SESSION_EVENT = "tbh:session";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errors: Record<string, string[]> = {},
    public code?: string,
    public retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** First message per field, for showing next to form fields. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.errors)) if (v?.[0]) out[k] = v[0];
    return out;
  }
}

const OFFLINE = "We couldn't reach TBH One. Check your internet connection and try again.";
const GENERIC = "Something went wrong on our side. Please try again in a few minutes.";

function storedToken(): string | null {
  try {
    const s = JSON.parse(readPref(SESSION_KEY) ?? "null");
    return typeof s?.token === "string" ? s.token : null;
  } catch {
    return null;
  }
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; token?: string | null; signal?: AbortSignal };

/**
 * Calls the API and returns the JSON body. Throws ApiError with a message that can be shown to the visitor as it is.
 * The stored sign-in token is sent automatically (pass token: null to send none).
 */
export async function api<T = unknown>(path: string, { method = "GET", body, token, signal }: Options = {}): Promise<T> {
  const auth = token === undefined ? storedToken() : token;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) headers.Authorization = `Bearer ${auth}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal, cache: "no-store" });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(OFFLINE, 0);
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Not JSON (for example a host error page)
  }
  if (res.ok) return (data ?? {}) as T;

  // A stored token the server no longer accepts (expired, signed out elsewhere, role changed): drop the session.
  if (res.status === 401 && auth && token === undefined) {
    try {
      window.localStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new Event(SESSION_EVENT));
    } catch {
      /* storage unavailable */
    }
  }
  const message = typeof data?.message === "string" && data.message ? data.message : res.status >= 500 ? GENERIC : "That didn't work. Please check and try again.";
  const errors = (data?.errors && typeof data.errors === "object" ? data.errors : {}) as Record<string, string[]>;
  const retry = typeof data?.retry_after === "number" ? data.retry_after : Number(res.headers.get("Retry-After")) || undefined;
  throw new ApiError(message, res.status, errors, typeof data?.code === "string" ? data.code : undefined, retry);
}

/** A message for any error thrown by api() (or anything else), safe to show. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return GENERIC;
}

/** Public settings the site reads at runtime (GET /config): whether SMS sign-in is on, campaign phase. Cached per page view. */
export type PublicConfig = { sms_enabled: boolean; registration_open: boolean; privacy_version: string; campaign: { phase: string; promotions_allowed: boolean; cutoff: string }; online_payments?: { enabled: boolean; mode: "test" | "live" | null; min_naira: number; max_naira: number } };
let configPromise: Promise<PublicConfig | null> | null = null;
export function publicConfig(): Promise<PublicConfig | null> {
  configPromise ??= api<PublicConfig>("/config", { token: null }).catch(() => {
    configPromise = null; // try again next time
    return null;
  });
  return configPromise;
}
