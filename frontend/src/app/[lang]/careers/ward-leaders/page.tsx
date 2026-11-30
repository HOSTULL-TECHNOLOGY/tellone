import "@/styles/participate.css";
import "@/styles/careers.css";
import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { href, type Locale } from "@/lib/i18n";
import { localeParams, pageMeta } from "@/lib/meta";
import { localeOf } from "@/components/participate/pageKit";
import { Breadcrumbs } from "@/components/ui/Page";
import { CareersContact, CPhoto, WardLeaderInfo } from "@/components/careers/WardLeaderInfo";
import { careersText } from "@/i18n/careers";
import { WardFinder } from "@/components/careers/WardFinder";
import { site } from "@/config/site";
import { hero, seo } from "@/data/careers";

export const generateStaticParams = localeParams;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const m = pageMeta(lang as Locale, "/careers/ward-leaders", seo.title, seo.description);
  return {
    ...m,
    title: { absolute: seo.title },
    openGraph: { ...m.openGraph, title: seo.ogTitle, description: seo.ogText },
    twitter: { ...m.twitter, title: seo.ogTitle, description: seo.ogText },
    keywords: [seo.primaryQuery, "become a ward leader Nigeria", "paid community organiser jobs Nigeria 2026", "Obi campaign ward leader", "NDC ward coordinator", "how I fit lead my ward for TBH One"],
  };
}


/**
 * /careers/ward-leaders — the publish-ready "Career Page content", in page order, with the public ward finder in the
 * hero (INEC's 8,809 wards, no status shown).
 */
export default async function WardLeadersCareersPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  const L = (p: string) => href(locale, p);
  const t = careersText(locale);
  const apply = L("/careers/ward-leaders/apply");



  return (
    <>
      {/* 1. Hero */}
      <section className="cw-hero" aria-labelledby="cw-h1">
        <div className="container">
          <Breadcrumbs locale={locale} items={[{ label: "Opportunities" }, { label: "Careers", path: "/careers" }, { label: "Ward Leaders" }]} />
          <div className="cw-hero-grid">
            <div className="cw-hero-copy">
              <p className="cw-eyebrow">{t.eyebrow}</p>
              <h1 id="cw-h1">{t.h1}</h1>
              <p className="cw-sub">{t.sub}</p>
              <p className="cw-intro">{t.intro}</p>
              <ul className="cw-reasons band-green" role="list" aria-label="Four reasons at a glance">
                {hero.reasons.map(([a, b]) => (
                  <li key={a}>
                    <Check size={18} aria-hidden />
                    <span>
                      <strong>{a}:</strong> {b}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="cw-ctas">
                <Link href={L("/join")} className="btn btn-lg btn-primary">
                  Join TBH One free
                </Link>
                <a href="#role" className="btn btn-lg btn-outline">
                  About the role
                </a>
              </div>
              <CPhoto name="22-careers-team-village-walk" className="cw-hero-photo" sizes="(min-width: 1050px) 620px, 100vw" eager />
              <p className="cw-trust">
                <ShieldCheck size={18} aria-hidden /> {t.trust}
              </p>
              <CareersContact />
            </div>
            <div className="cw-hero-finder" id="find-your-ward">
              <h2 className="cw-finder-title">{t.finder}</h2>
              <WardFinder joinHref={L("/join")} shareUrl={`https://${site.domain}/careers/ward-leaders`} compact />
              <p className="small muted">Online applications for ward leaders open soon on TBH One. Join free now so you are ready.</p>
            </div>
          </div>
        </div>
      </section>

      <div id="role">
        <WardLeaderInfo locale={locale} apply={apply} checkHref="#find-your-ward" finalH2={t.finalH2} />
      </div>
    </>
  );
}
