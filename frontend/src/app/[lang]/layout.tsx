import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import "@/styles/chrome.css";
import "@/styles/ui.css";
import { getDict } from "@/i18n";
import { href, isLocale, localeMeta, locales, type Locale } from "@/lib/i18n";
import { themeBootScript } from "@/lib/prefs";
import { phaseAt } from "@/lib/campaign";
import { site } from "@/config/site";
import { TopBar } from "@/components/chrome/TopBar";
import { Ticker } from "@/components/chrome/Ticker";
import { SiteHeader } from "@/components/chrome/SiteHeader";
import { StickyPlayer } from "@/components/chrome/StickyPlayer";
import { Logo } from "@/components/chrome/Logo";
import { Footer } from "@/components/chrome/Footer";
import { QuickActions } from "@/components/chrome/QuickActions";
import { SupportLauncher } from "@/components/chrome/SupportLauncher";
import { CookieBanner } from "@/components/chrome/CookieBanner";
import { Clarity } from "@/components/chrome/Clarity";
import { GoogleTagConsent } from "@/components/chrome/GoogleTagConsent";
import { CONSENT_VERSION } from "@/config/consent";
import { DraftNotice } from "@/components/chrome/DraftNotice";
import { Toaster } from "@/components/ui/Toast";
import { FileModeShim } from "@/components/FileModeShim";
import { Motion } from "@/components/Motion";
import { RegisterPrompt } from "@/components/chrome/RegisterPrompt";
import { ServiceWorker } from "@/components/ServiceWorker";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f2f3ed",
};

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getDict(lang);
  return {
    metadataBase: new URL(site.url),
    title: { default: t.meta.homeTitle, template: "%s | TBH One" },
    description: t.meta.homeDescription,
    applicationName: "TBH One",
    icons: { icon: "/brand/icon-192.png", apple: "/brand/icon-192.png" },
    manifest: "/manifest.webmanifest",
    openGraph: { siteName: "TBH One", type: "website", locale: localeMeta[lang].hreflang },
    twitter: { card: "summary_large_image" },
    // Google Search Console: <meta name="google-site-verification"> in the <head> of every page, the home page included
    verification: { google: site.googleSiteVerification },
    // Draft translations stay out of the index until translators approve them (Plan C9).
    robots: lang === "en" ? undefined : { index: false, follow: true },
  };
}

/**
 * The Google tag supplied for the container, in the order Google requires: the dataLayer and gtag() lines, then the
 * Consent Mode defaults (denied until the visitor accepts, or their saved choice), then the container script itself.
 * The container is added from this one script, so the defaults are always set before it runs.
 */
const googleTag = (id: string) => `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
(function(){var c=null;try{c=JSON.parse(localStorage.getItem('tbh-consent')||'null');}catch(e){}
if(!c||c.v!==${CONSENT_VERSION})c={};
var a=c.analytics===true?'granted':'denied',m=c.marketing===true?'granted':'denied';
gtag('consent','default',{analytics_storage:a,ad_storage:m,ad_user_data:m,ad_personalization:m,wait_for_update:500});})();
gtag('js', new Date());
(function(){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${id}';document.head.appendChild(s);})();`;

export default async function LangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const locale = lang as Locale;
  const t = getDict(locale);
  const L = (p: string) => href(locale, p);

  return (
    <html lang={localeMeta[locale].htmlLang} suppressHydrationWarning>
      <head>
        {/* Google tag (Google Tag Manager), the first thing in <head>. Left out of the offline review preview. */}
        {site.googleTagManagerId && process.env.NEXT_PUBLIC_STATIC_FILE !== "1" && <script dangerouslySetInnerHTML={{ __html: googleTag(site.googleTagManagerId) }} />}
        <FileModeShim />
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {process.env.NEXT_PUBLIC_STATIC_FILE !== "1" && (
          <>
            {/* Offline export embeds the fonts in the CSS instead (file:// cannot fetch font files). */}
            <link rel="preload" href="/fonts/noto-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
            <link rel="preload" href="/fonts/noto-serif-display-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
          </>
        )}
      </head>
      <body>
        <a href="#main" className="skip-link">
          {t.common.skipToContent}
        </a>
        <div className="split-rule" aria-hidden />
        <TopBar locale={locale} t={t} />
        <Ticker t={t} electionHref={L("/election")} initialPhase={phaseAt()} />
        <SiteHeader locale={locale} t={t} logo={<Logo locale={locale} />} player={<StickyPlayer t={t.player} locale={locale} allHref={L("/media/theme-song")} />} />
        <DraftNotice locale={locale} t={t} englishHref="/" />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <Footer locale={locale} t={t} />
        <QuickActions locale={locale} t={t} />
        <SupportLauncher t={t.support} locale={locale} contactHref={L("/contact")} verifyHref={L("/verify")} />
        <CookieBanner t={t.cookies} policyHref={L("/cookies")} />
        {/* Microsoft Clarity: public pages only, after analytics consent (never on staff dashboards) */}
        <Clarity />
        {/* Google tag: passes the visitor's cookie choices to Google Consent Mode when they change */}
        <GoogleTagConsent />
        <Toaster />
        <Motion />
        <RegisterPrompt joinHref={L("/join")} />
        <ServiceWorker />
      </body>
    </html>
  );
}
