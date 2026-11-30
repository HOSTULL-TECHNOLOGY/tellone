import "@/styles/participate.css";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { PageHeader, Section } from "@/components/ui/Page";
import { EventsLive } from "@/components/content/LiveContent";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/events", "Events — TBH One", "TBH One village meetings, trainings and online calls across Nigeria, with dates, places and a reminder for your calendar.");

/** Published events, loaded from the API (they are published from the National Command Centre after the build). */
export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <PageHeader
        locale={locale}
        crumbs={[{ label: "Campaign Hub" }, { label: "Events" }]}
        title="Events"
        answer="Village meetings, trainings and online calls published by the TBH One team, with the date, the place and a reminder you can add to your calendar. All times are Nigerian time (WAT)."
      />
      <Section>
        <EventsLive locale={locale} />
      </Section>
    </>
  );
}
