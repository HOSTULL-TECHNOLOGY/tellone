import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ComingSoonPage } from "@/components/ui/ComingSoon";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/jobs", "Jobs at TBH One", "Paid, project-based and volunteer roles at TBH One will be listed here when they are open.");

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <ComingSoonPage
      locale={locale}
      crumbs={[{"label": "Opportunities"}, {"label": "Jobs"}]}
      title="Jobs at TBH One"
      answer="Paid, project-based and volunteer roles — call centre agents, photographers, video editors, translators, logistics and more — will be listed here when they open, with the pay, the place and how to apply."
      notice="No jobs are open right now. Members can already apply for leader, creator, vendor and aspirant roles from their dashboard, and anyone can volunteer."
      links={[{"label": "Volunteer with TBH One", "path": "/groups", "primary": true}, {"label": "Ward leaders", "path": "/careers/ward-leaders"}]}
    />
  );
}
