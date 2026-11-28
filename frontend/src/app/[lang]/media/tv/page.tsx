import "@/styles/participate.css";
import { Tv } from "lucide-react";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Notice, PageHeader, Section } from "@/components/ui/Page";
import { VideoCard } from "@/components/home/VideoCard";
import { videos } from "@/data/videos";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor(
  "/media/tv",
  "TBH One TV — schedule and videos",
  "TBH One TV will stream explainers, community project updates, voter education and the theme songs. Watch Peter Obi's interviews now.",
);

export default async function TvPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <PageHeader
        locale={locale}
        crumbs={[{ label: "Media Hub", path: "/media" }, { label: "TBH One TV" }]}
        title="TBH One TV"
        answer="TBH One TV will stream continuously once it starts: morning briefings, voter clinics, updates from funded projects, street stories from members and an evening music hour. Every video has a transcript and captions in five languages. Playing a video pauses the theme song, and nothing plays with sound until you press play."
      />
      <Section title="Live stream">
        <div className="tv-live">
          <div className="tv-live-screen">
            <img src="/people/peter-obi-560.webp" alt="" className="tv-live-a" loading="lazy" />
            <img src="/people/rabiu-musa-kwankwaso-441.webp" alt="" className="tv-live-b" loading="lazy" />
            <div className="tv-live-text">
              <span className="tv-live-badge">
                <Tv size={16} aria-hidden /> TBH One TV
              </span>
              <p className="tv-live-big">The live stream starts soon</p>
              <p>Until it starts, watch Peter Obi&apos;s interviews below.</p>
            </div>
          </div>
        </div>
      </Section>
      <Section title="Peter Obi on video" intro="Interviews with the NDC presidential candidate, published on YouTube by the broadcasters.">
        <div className="vcard-grid">
          {videos.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
        <p className="small muted" style={{ marginTop: "var(--s3)" }}>
          Videos play from YouTube. TBH One does not own them; each belongs to the channel that published it.
        </p>
      </Section>
    </>
  );
}
