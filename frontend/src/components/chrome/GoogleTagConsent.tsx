"use client";

import { useEffect } from "react";
import type { Consent } from "./CookieBanner";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Google tag (Google Tag Manager): the tag in <head> sets Consent Mode defaults from the visitor's saved choice. This
 * passes later choices from the cookie banner to Google, so Google's analytics and advertising cookies follow them.
 */
export function GoogleTagConsent() {
  useEffect(() => {
    const onConsent = (e: Event) => {
      const c = (e as CustomEvent<Consent>).detail;
      if (!c || typeof window.gtag !== "function") return;
      const m = c.marketing ? "granted" : "denied";
      window.gtag("consent", "update", { analytics_storage: c.analytics ? "granted" : "denied", ad_storage: m, ad_user_data: m, ad_personalization: m });
    };
    window.addEventListener("tbh:consent", onConsent);
    return () => window.removeEventListener("tbh:consent", onConsent);
  }, []);
  return null;
}
