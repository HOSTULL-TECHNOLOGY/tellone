import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ComingSoonPage } from "@/components/ui/ComingSoon";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/giveaway", "Daily giveaway — TBH One", "The TBH One daily giveaway is not open yet. Entry will be free and never tied to how anyone votes.");

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <ComingSoonPage
      locale={locale}
      crumbs={[{"label": "Get Involved"}, {"label": "Daily giveaway"}]}
      title="Daily giveaway"
      answer="The daily giveaway will reward members for taking part. Entry will be free, the draw will be recorded and auditable, and no prize will ever depend on how anyone votes. All giveaways stop at the campaign cut-off at 11:59 pm on Thursday 14 January 2027."
      notice="The giveaway is not open yet. There is no prize, entry or draw until it opens. If anyone asks you to pay to enter a TBH One giveaway, it is a scam: please report it."
      links={[{"label": "Join TBH One free", "path": "/join", "primary": true}, {"label": "Report a scam", "path": "/report"}]}
    />
  );
}
