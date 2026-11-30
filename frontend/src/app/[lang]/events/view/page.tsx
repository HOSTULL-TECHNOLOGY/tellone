import "@/styles/participate.css";
import "@/styles/content.css";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Breadcrumbs, Section } from "@/components/ui/Page";
import { EventDetail } from "@/components/content/LiveContent";

/** One published event, loaded from the API by ?slug= (events are published after the site is built). */
export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/events/view", "TBH One event", "A TBH One event: date, place, organiser and a reminder for your calendar.", { noindex: true });

export default async function EventViewPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <div className="container">
        <Breadcrumbs locale={locale} items={[{ label: "Campaign Hub" }, { label: "Events", path: "/events" }, { label: "Event" }]} />
      </div>
      <Section narrow>
        <EventDetail locale={locale} />
      </Section>
    </>
  );
}
