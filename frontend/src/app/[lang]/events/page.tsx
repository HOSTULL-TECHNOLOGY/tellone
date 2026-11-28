import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ComingSoonPage } from "@/components/ui/ComingSoon";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/events", "Events — TBH One", "TBH One events, village meetings and trainings across Nigeria will be listed here with dates, places and reminders.");

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <ComingSoonPage
      locale={locale}
      crumbs={[{"label": "Campaign Hub"}, {"label": "Events"}]}
      title="Events"
      answer="Village meetings, trainings, rallies and online calls organised by verified TBH One teams will be listed here with the date, the place and a reminder you can add to your calendar."
      notice="The events calendar opens once organisers can submit events and state teams approve them. Nothing is listed until then."
      links={[{"label": "Join TBH One free", "path": "/join", "primary": true}, {"label": "Election timeline", "path": "/election"}]}
    />
  );
}
