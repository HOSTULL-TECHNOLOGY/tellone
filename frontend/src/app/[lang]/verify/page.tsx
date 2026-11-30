import Link from "next/link";
import { notFound } from "next/navigation";
import "@/styles/content.css";
import { href, isLocale, type Locale } from "@/lib/i18n";
import { localeParams, pageMeta, site } from "@/lib/meta";
import { socialLabels } from "@/config/site";
import { CtaBand, Notice, PageHeader, Section } from "@/components/ui/Page";
import { LeaderIdCheck } from "@/components/content/LeaderIdCheck";

export const generateStaticParams = localeParams;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return pageMeta(lang as Locale, "/verify", "Verify official TBH One channels and leader IDs", "Check that a TBH One phone number, social account, app or leader ID is genuine before you pay, share data or meet anyone.", { noindex: true });
}

export default async function VerifyPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const L = (p: string) => href(lang, p);
  const pending = <span className="chip">Pending — not yet published</span>;
  const channels: { label: string; value: string | null; link?: (v: string) => string }[] = [
    { label: "Website", value: site.domain, link: () => `https://${site.domain}` },
    { label: "WhatsApp number", value: site.contact.whatsappNumber ? site.contact.whatsappDisplay : null, link: () => `https://wa.me/${site.contact.whatsappNumber}` },
    { label: "Toll-free line (free, 24 hours)", value: site.contact.tollFree, link: () => `tel:${site.contact.tollFreeTel}` },
    { label: "Email", value: site.contact.email, link: (v) => `mailto:${v}` },
    { label: "Press email", value: site.contact.pressEmail, link: (v) => `mailto:${v}` },
    ...(Object.keys(socialLabels) as (keyof typeof site.social)[]).map((k) => ({ label: socialLabels[k], value: site.social[k], link: (v: string) => v })),
    { label: "Android app", value: site.apps.android, link: (v) => v },
    { label: "iPhone app", value: site.apps.ios, link: (v) => v },
  ];
  return (
    <>
      <PageHeader
        locale={lang}
        crumbs={[{ label: "Resources" }, { label: "Verify" }]}
        title="Verify official channels and leader IDs"
        answer="Scammers copy campaigns. Before you pay anyone, share personal details or meet someone claiming to represent TBH One, check here. This page lists every official TBH One channel; anything not on it is not us. You can also check a leader's ID. Membership is free, and no genuine leader will ask you to pay into a personal account."
        updated="2026-10-23"
      />
      <Section id="channels" title="Official channels" narrow>
        <ul className="channel-list" role="list">
          {channels.map((c) => (
            <li key={c.label}>
              <strong>{c.label}</strong>
              {c.value ? (
                <a href={c.link ? c.link(c.value) : undefined} rel="noopener noreferrer" target={c.link && c.link(c.value).startsWith("http") ? "_blank" : undefined}>
                  {c.value}
                </a>
              ) : (
                pending
              )}
            </li>
          ))}
        </ul>
        <p className="small muted" style={{ marginTop: 12 }}>
          A channel marked pending has not been launched. Any account, number or app using the TBH One name before it appears here is not official.
        </p>
      </Section>
      <Section id="leader" title="Check a leader ID" alt narrow>
        <p>
          Every TBH One leader has a member card with a member ID. Type it here to check that the person is an active street
          leader, ward leader, state coordinator or country coordinator, and where they serve. Names are never shown.
        </p>
        <LeaderIdCheck reportHref={href(lang, "/report")} />
      </Section>
      <Section id="rules" title="Three rules that keep you safe" narrow>
        <Notice tone="warn">
          TBH One will never ask for your PVC number, a photograph of your ballot, your bank PIN or a one-time password. We never collect cash on behalf of a project. Membership is always free.
        </Notice>
      </Section>
      <CtaBand
        title="Seen something suspicious?"
        actions={
          <>
            <Link href={L("/report")} className="btn btn-primary">Report a concern</Link>
            <Link href={L("/safeguarding")} className="btn btn-outline">Safeguarding policy</Link>
          </>
        }
      />
    </>
  );
}
