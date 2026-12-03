"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hasConsent, type Consent } from "./CookieBanner";
import { site } from "@/config/site";

declare global {
  interface Window {
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

/** Pages whose whole content is personal (sign-in, joining, reporting a concern, payment receipts): masked in replays. */
const PRIVATE_PAGES = /(^|\/)(join|login|logout|report|verify|projects\/paid|careers\/ward-leaders\/apply)(\/|$)/;
const CLARITY_SCRIPT_ID = "ms-clarity";
const CLARITY_COOKIES = ["_clck", "_clsk"];

const mask = (el: Element) => el.setAttribute("data-clarity-mask", "True");

function ensureClient(): NonNullable<Window["clarity"]> {
  if (window.clarity) return window.clarity;
  // Microsoft's own snippet (same as the tag from the Clarity dashboard), added only after consent
  const client: NonNullable<Window["clarity"]> = Object.assign((...args: unknown[]) => {
    (window.clarity!.q = window.clarity!.q || []).push(args);
  });
  window.clarity = client;
  return client;
}

function grantConsent() {
  // Clarity is analytics only. Advertising storage stays denied even when the separate marketing category is accepted.
  ensureClient()("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
}

function load(id: string) {
  grantConsent();
  if (document.getElementById(CLARITY_SCRIPT_ID)) return;
  const s = document.createElement("script");
  s.id = CLARITY_SCRIPT_ID;
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${id}?ref=bwt`;
  s.onerror = () => {
    s.remove();
    delete window.clarity;
  };
  document.head.appendChild(s);
}

/** Withdrawing consent: remove Clarity's cookies and reload, so nothing of it keeps running. */
function unload() {
  const wasRunning = Boolean(window.clarity || document.getElementById(CLARITY_SCRIPT_ID));
  // Tell Clarity first so it ends the session and removes cookies it owns.
  window.clarity?.("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
  window.clarity?.("consent", false);
  // Also clear its first-party cookies ourselves. Third-party Microsoft cookies cannot be removed by this origin.
  const host = location.hostname.replace(/^www\./, "");
  for (const name of CLARITY_COOKIES) {
    for (const domain of ["", `; domain=${location.hostname}`, `; domain=.${host}`]) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain}; SameSite=Lax`;
    }
  }
  if (wasRunning) location.reload();
}

function maskPrivateContent(path: string) {
  document.querySelectorAll("form, [data-private]").forEach(mask);
  const main = document.querySelector("main");
  if (!main) return;
  if (PRIVATE_PAGES.test(path)) mask(main);
  else main.removeAttribute("data-clarity-mask");
}

function maskAddedContent(records: MutationRecord[]) {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches("form, [data-private]")) mask(node);
      node.querySelectorAll("form, [data-private]").forEach(mask);
    }
  }
}

/**
 * Microsoft Clarity (heatmaps and session replays) on the public site only, and only after the visitor accepts
 * analytics cookies. Every form, the signed-in member's name, and whole personal pages are masked, so replays never
 * show what people type or who they are. Staff dashboards use another layout and never load it.
 */
export function Clarity() {
  const path = usePathname() ?? "";

  useEffect(() => {
    const id = site.clarityProjectId;
    if (!id) return;
    // Apply privacy boundaries before the analytics script is inserted.
    maskPrivateContent(path);
    if (hasConsent("analytics")) load(id);
    const onConsent = (e: Event) => ((e as CustomEvent<Consent>).detail?.analytics ? load(id) : unload());
    window.addEventListener("tbh:consent", onConsent);
    // Mask forms and explicitly private content that client-side UI adds later.
    const mo = new MutationObserver(maskAddedContent);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("tbh:consent", onConsent);
      mo.disconnect();
    };
  }, []);

  useEffect(() => {
    maskPrivateContent(path);
  }, [path]);

  return null;
}
