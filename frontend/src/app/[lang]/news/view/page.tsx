import "@/styles/content.css";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Breadcrumbs, Section } from "@/components/ui/Page";
import { ArticleDetail } from "@/components/content/LiveContent";

/**
 * One published article. Articles are published from the dashboard after the site is built, so this single page loads
 * the article named in ?slug= from the API in the browser.
 */
export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/news/view", "TBH One article", "An article from the TBH One editorial team, with its sources.", { noindex: true });

export default async function ArticleViewPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <div className="container">
        <Breadcrumbs locale={locale} items={[{ label: "Campaign Hub" }, { label: "News", path: "/news" }, { label: "Article" }]} />
      </div>
      <Section narrow>
        <ArticleDetail locale={locale} />
      </Section>
    </>
  );
}
