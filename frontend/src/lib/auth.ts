"use client";

import { useEffect, useState } from "react";
import { roleByKey, type RoleKey } from "@/data/roles";
import { api, SESSION_EVENT, SESSION_KEY } from "./api";
import { readPref, writePref } from "./prefs";

/**
 * Accounts on the TBH One API (/api/v1/auth, /api/v1/me).
 * The sign-in token is kept in this browser (localStorage) and sent as a Bearer token; the server decides what it opens.
 * Roles above Member need a second step: a 6-digit code emailed to the member (POST /auth/2fa/send, /auth/2fa/verify).
 */

/** The user as the API returns it (UserResource). */
export type ApiUser = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  email_verified: boolean;
  phone: string | null;
  phone_verified: boolean;
  language: string;
  country: string | null;
  state: { slug: string; name: string } | null;
  lga: { slug: string; name: string } | null;
  ward: string | null;
  first_action: "tell" | "bring" | "help" | null;
  referral_code: string;
  joined_at: string | null;
  roles: string[];
};

/** The signed-in member, in the shape the website's pages use. */
export type AccountUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  language: string;
  country?: string;
  state: string;
  stateSlug?: string;
  lga: string;
  lgaSlug?: string;
  ward?: string;
  street?: string; // not collected by the API; kept for pages that show it when present
  firstAction?: "tell" | "bring" | "help";
  referralCode: string;
  joinedAt?: string;
  roles: RoleKey[];
};

export type Session = { userId: string; activeRole: RoleKey; twoFactorOk: boolean; since: string };
type Stored = { token: string; user: ApiUser; activeRole: RoleKey; twoFactorOk: boolean; since: string };

/** Member ID as printed on the member card and sent to the CRM (same format as the API: TBH-0000123). */
export const memberRef = (id: string | number) => `TBH-${String(id).padStart(7, "0")}`;

export function toAccountUser(u: ApiUser): AccountUser {
  const known = u.roles.filter((r): r is RoleKey => !!roleByKey(r));
  return {
    id: String(u.id),
    firstName: u.first_name,
    lastName: u.last_name,
    email: u.email,
    emailVerified: u.email_verified,
    phone: u.phone ?? "",
    phoneVerified: u.phone_verified,
    language: u.language,
    country: u.country && u.country !== "Nigeria" ? u.country : undefined,
    state: u.state?.name ?? "",
    stateSlug: u.state?.slug,
    lga: u.lga?.name ?? "",
    lgaSlug: u.lga?.slug,
    ward: u.ward ?? undefined,
    firstAction: u.first_action ?? undefined,
    referralCode: u.referral_code,
    joinedAt: u.joined_at ?? undefined,
    roles: known.length ? known : ["member"],
  };
}

/** The dashboard to open first: the first role above Member, otherwise Member. */
export function primaryRole(roles: RoleKey[]): RoleKey {
  return roles.find((r) => r !== "member") ?? "member";
}

function readStored(): Stored | null {
  try {
    const s = JSON.parse(readPref(SESSION_KEY) ?? "null");
    return s && typeof s.token === "string" && s.user ? (s as Stored) : null;
  } catch {
    return null;
  }
}
function writeStored(s: Stored | null) {
  writePref(SESSION_KEY, s ? JSON.stringify(s) : null);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EVENT));
}
function startSession(token: string, user: ApiUser, twoFactorOk: boolean) {
  const roles = toAccountUser(user).roles;
  writeStored({ token, user, activeRole: primaryRole(roles), twoFactorOk, since: new Date().toISOString() });
}

/** The current session, or null. */
export function readSession(): Session | null {
  const s = readStored();
  return s ? { userId: String(s.user.id), activeRole: s.activeRole, twoFactorOk: s.twoFactorOk, since: s.since } : null;
}
export function currentUser(): AccountUser | null {
  const s = readStored();
  return s ? toAccountUser(s.user) : null;
}

type AuthResult = { token: string; user: ApiUser; two_factor_required?: boolean };

/** Email + password sign-in. Returns whether the second step (emailed code) is still needed. */
export async function login(email: string, password: string): Promise<{ user: AccountUser; twoFactorRequired: boolean }> {
  const r = await api<AuthResult>("/auth/login", { method: "POST", body: { email, password }, token: null });
  startSession(r.token, r.user, !r.two_factor_required);
  return { user: toAccountUser(r.user), twoFactorRequired: !!r.two_factor_required };
}

export type RegisterPayload = {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  phone: string;
  language: string;
  country?: string;
  state?: string;
  lga?: string;
  ward?: string;
  first_action?: "tell" | "bring" | "help";
  referral_code?: string;
  adult_confirmed: boolean;
  terms_accepted: boolean;
  consents: { membership: boolean; sms_whatsapp: boolean; ai_calls: boolean; photos: boolean };
};

/** Creates the account and signs the new member in. */
export async function register(p: RegisterPayload): Promise<{ user: AccountUser; verificationEmailSent: boolean }> {
  const r = await api<AuthResult & { verification_email_sent: boolean }>("/auth/register", { method: "POST", body: p, token: null });
  startSession(r.token, r.user, true);
  return { user: toAccountUser(r.user), verificationEmailSent: r.verification_email_sent };
}

/** SMS sign-in (only when the API reports sms_enabled). */
export async function requestOtp(phone: string): Promise<{ message: string; resendIn: number }> {
  const r = await api<{ message: string; resend_in: number }>("/auth/request-otp", { method: "POST", body: { phone, purpose: "login" }, token: null });
  return { message: r.message, resendIn: r.resend_in };
}
export async function verifyOtp(phone: string, code: string): Promise<{ user: AccountUser; twoFactorRequired: boolean }> {
  const r = await api<AuthResult>("/auth/verify-otp", { method: "POST", body: { phone, code }, token: null });
  startSession(r.token, r.user, !r.two_factor_required);
  return { user: toAccountUser(r.user), twoFactorRequired: !!r.two_factor_required };
}

/** Second step for roles above Member: email a code, then verify it (the server issues a new, short-lived token). */
export async function sendTwoFactor(): Promise<string> {
  return (await api<{ message: string }>("/auth/2fa/send", { method: "POST" })).message;
}
export async function verifyTwoFactor(code: string): Promise<void> {
  const r = await api<AuthResult>("/auth/2fa/verify", { method: "POST", body: { code } });
  const cur = readStored();
  writeStored({ token: r.token, user: r.user, activeRole: cur?.activeRole ?? primaryRole(toAccountUser(r.user).roles), twoFactorOk: true, since: new Date().toISOString() });
}

export async function forgotPassword(email: string): Promise<string> {
  return (await api<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email }, token: null })).message;
}
export async function resetPassword(p: { token: string; email: string; password: string; password_confirmation: string }): Promise<string> {
  return (await api<{ message: string }>("/auth/reset-password", { method: "POST", body: p, token: null })).message;
}
export async function resendVerification(): Promise<string> {
  return (await api<{ message: string }>("/auth/email/resend", { method: "POST" })).message;
}

/** Re-reads the account from the server (roles, verification, second step). Signs out locally if the token is no longer valid. */
export async function refreshUser(): Promise<void> {
  const cur = readStored();
  if (!cur) return;
  try {
    const r = await api<{ user: ApiUser; two_factor: { required: boolean; passed: boolean } }>("/me");
    const roles = toAccountUser(r.user).roles;
    const latest = readStored(); // may have changed while the request ran
    if (!latest || latest.token !== cur.token) return;
    writeStored({ ...latest, user: r.user, twoFactorOk: r.two_factor.passed, activeRole: roles.includes(latest.activeRole) ? latest.activeRole : primaryRole(roles) });
  } catch {
    // 401 already cleared the session in api(); keep the cached user on network errors
  }
}

/** After the API returns an updated user (PATCH /me and similar): keep the stored session in step. */
export function storeUser(user: ApiUser) {
  const s = readStored();
  if (s) writeStored({ ...s, user });
}

/** After the account is deleted: forget the session here (the server has already revoked every token). */
export function forgetSession() {
  writeStored(null);
}

export function switchRole(role: RoleKey) {
  const s = readStored();
  if (s) writeStored({ ...s, activeRole: role });
}

/** Signs out on the server (best effort) and in this browser. */
export async function signOut(): Promise<void> {
  const s = readStored();
  writeStored(null);
  if (s) await api("/auth/logout", { method: "POST", token: s.token }).catch(() => undefined);
}

let refreshedThisPage = false;

/** Current session + user. `ready` is false until storage has been read (avoids hydration flashes). Checked with the server once per page. */
export function useSession() {
  const [state, setState] = useState<{ ready: boolean; session: Session | null; user: AccountUser | null }>({ ready: false, session: null, user: null });
  useEffect(() => {
    const sync = () => setState({ ready: true, session: readSession(), user: currentUser() });
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync);
    if (!refreshedThisPage && readStored()) {
      refreshedThisPage = true;
      void refreshUser();
    }
    return () => {
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return state;
}

/** Where to go after signing in: ?next= (same-site paths only), else the member's first dashboard. */
/**
 * The ?next= address to return to after signing in, only if it is a plain path on this site (no other host, no
 * spaces or odd characters); otherwise null, and the caller sends the member to their own dashboard.
 */
export function safeNext(): string | null {
  const n = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
  return n && /^\/(?!\/)[A-Za-z0-9\-._~/?=&%]*$/.test(n) ? n : null;
}

export function afterSignInPath(user: AccountUser, twoFactorRequired: boolean): string {
  const next = safeNext() ?? `/dashboard/${primaryRole(user.roles)}`;
  return twoFactorRequired ? `/login/2fa?next=${encodeURIComponent(next)}` : next;
}
