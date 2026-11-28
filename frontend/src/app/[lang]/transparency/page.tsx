import Link from "next/link";
import { notFound } from "next/navigation";
import "@/styles/content.css";
import { href, isLocale, type Locale } from "@/lib/i18n";
import { localeParams, pageMeta } from "@/lib/meta";
import { EmptyState, Faq, PageHeader, Section, Sources } from "@/components/ui/Page";
import { TransparencyReport } from "@/components/content/TransparencyLive";
import { JsonLd } from "@/lib/seo";
import { site } from "@/config/site";
import { CONCEPT_NOTE, PRD } from "@/data/factsheet";

export const generateStaticParams = localeParams;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return pageMeta(lang as Locale, "/transparency", "Transparency: where TBH One’s money comes from and goes", "Live funding counter, monthly income and spend by category as tables and CSV, and every awarded vendor contract with its reason.");
}

export default async function TransparencyPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const L = (p: string) => href(lang, p);
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Dataset",
          name: "TBH One monthly income and spend by category",
          description: "Monthly public summary of income received and spend by category (team, technology, voter contact, media, street activation, community projects, rewards), generated from the TBH One finance ledger.",
          creator: { "@id": `${site.url}/#organization` },
          license: "https://creativecommons.org/licenses/by/4.0/",
          temporalCoverage: "2026-11/..",
          variableMeasured: ["Income (NGN)", "Contributions", "Spend (NGN)"],
          distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${site.url}${L("/transparency")}#monthly` },
        }}
      />
      <PageHeader
        locale={lang}
        crumbs={[{ label: "The Movement", path: "/about" }, { label: "Transparency" }]}
        title="Transparency: TBH One income and spend"
        answer="Every naira TBH One receives is recorded against a named contributor and a published project. This page shows a live funding counter, a monthly public summary of income and spend by category — generated from the ledger, never typed by hand — with CSV downloads, and every awarded vendor contract with its value and the reason it was awarded."
      />
      <Section id="monthly" title="Income and spend by month" intro="Generated from the finance ledger each time this page opens, never typed by hand (PRD FN-5, FN-6).">
        <TransparencyReport />
      </Section>

      <Section id="contracts" title="Awarded vendor contracts" intro="Every awarded contract is listed with the vendor’s name, value and the published reason for the award (PRD VN acceptance criteria).">
        <EmptyState title="No vendor contracts awarded yet" text="Each contract will be listed here with the vendor's name, its value and the reason it was awarded." />
      </Section>

      <Section id="rules" title="The controls behind these numbers" alt narrow>
        <ul className="prose" style={{ paddingLeft: "1.4em" }}>
          <li>Every contribution is linked to a named contributor so the party can meet its disclosure and spending-limit duties under the Electoral Act 2026.</li>
          <li>Contributions of ₦1,000,000 or more in one payment or one month trigger ID and source-of-funds checks; ₦5,000,000 or more needs legal review before funds are used.</li>
          <li>Funds originating outside Nigeria are held until legal clearance is recorded.</li>
          <li>Every payout needs two different people: one approves, another releases.</li>
          <li>Field payments are released only against approved proof; duplicate photos are flagged automatically.</li>
        </ul>
        <p style={{ marginTop: 16 }}>
          Want to fund something specific? <Link href={L("/projects")}>See projects open for funding</Link>.
        </p>
        <Faq
          items={[
            { q: "Where do these figures come from?", a: "From the TBH One finance ledger, at the moment you open this page. Only money that has been received, or cleared after ID, source-of-funds or legal checks, is counted. Money still held for checks is not." },
            { q: "Can I download the data?", a: "Yes — use Download CSV above. The same figures are published here as HTML tables so anyone can read and cite them." },
          ]}
        />
        <Sources items={[{ label: CONCEPT_NOTE }, { label: PRD }]} />
      </Section>
    </>
  );
}
