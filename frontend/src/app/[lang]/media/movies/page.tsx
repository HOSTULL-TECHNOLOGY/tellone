import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ComingSoonPage } from "@/components/ui/ComingSoon";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/media/movies", "TBH One movies", "Short films from TBH One will premiere here.");

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <ComingSoonPage
      locale={locale}
      crumbs={[{"label": "Media Hub", "path": "/media"}, {"label": "Movies"}]}
      title="Movies"
      answer="Short films and documentaries made with TBH One members will premiere here."
      notice="No films have been released yet. Titles, running times and artwork are published with each release."
      links={[{"label": "Theme songs", "path": "/media/theme-song", "primary": true}, {"label": "Gallery", "path": "/media/gallery"}]}
    />
  );
}
