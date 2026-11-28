import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ComingSoonPage } from "@/components/ui/ComingSoon";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/news", "TBH One news", "News and articles from TBH One, published by the editorial team.");

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <ComingSoonPage
      locale={locale}
      crumbs={[{"label": "Campaign Hub"}, {"label": "News"}]}
      title="News"
      answer="Articles and updates from the TBH One editorial team will be published here, each with its sources."
      notice="No articles have been published yet. In the meantime, the answers and fact-checks pages explain TBH One with sources."
      links={[{"label": "Answers", "path": "/answers", "primary": true}, {"label": "Fact-checks", "path": "/fact-check"}]}
    />
  );
}
