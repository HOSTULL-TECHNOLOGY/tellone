import "@/styles/content.css";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { PageHeader, Section } from "@/components/ui/Page";
import { NewsLive } from "@/components/content/LiveContent";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/news", "TBH One news", "News and articles from TBH One, published by the editorial team, each with its sources.");

/** Published articles, loaded from the API (they are published from the National Command Centre after the build). */
export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <PageHeader locale={locale} crumbs={[{ label: "Campaign Hub" }, { label: "News" }]} title="News" answer="Articles and updates from the TBH One editorial team, each with its sources." />
      <Section narrow>
        <NewsLive locale={locale} />
      </Section>
    </>
  );
}
