import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ComingSoonPage } from "@/components/ui/ComingSoon";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/map", "Where TBH One is active — map", "A map of TBH One members, leaders, projects and events by state will appear here once live records are connected.");

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <ComingSoonPage
      locale={locale}
      crumbs={[{"label": "The Movement"}, {"label": "Map"}]}
      title="Where TBH One is active"
      answer="This map will show TBH One members, ward and street leaders, projects and events in each state and LGA, using live records only."
      notice="The map appears once enough live records exist to show. No estimated or sample figures are shown in the meantime."
      links={[{"label": "Browse the states", "path": "/states", "primary": true}, {"label": "Projects", "path": "/projects"}]}
    />
  );
}
