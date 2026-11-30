import "@/styles/home.css";
import { href } from "@/lib/i18n";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { PageHeader, Section } from "@/components/ui/Page";
import { ReachExplorer } from "@/components/home/ReachExplorer";
import { states } from "@/data/states";
import { WARD_COUNTS, WARDS_TOTAL } from "@/data/ward-counts";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor(
  "/map",
  "Nigeria, state by state — TBH One map",
  "A map of Nigeria's 36 states and the FCT with their LGAs and electoral wards. Pick a state to see it, then find your ward. Member and leader figures per state are added once they are live.",
);

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  const L = (p: string) => href(locale, p);
  return (
    <>
      <PageHeader
        locale={locale}
        crumbs={[{ label: "The Movement" }, { label: "Map" }]}
        title="Nigeria, state by state"
        answer={`TBH One is organised ward by ward: 36 states, the FCT, 774 LGAs and ${WARDS_TOTAL.toLocaleString("en-NG")} electoral wards. Pick a state to see it, then find your ward. Member, leader and project figures per state are added here once they are live; no estimates are shown.`}
      />
      <Section>
        <ReachExplorer stateHref={Object.fromEntries(states.map((st) => [st.slug, L(`/states/${st.slug}`)]))} wardCounts={WARD_COUNTS} findHref={L("/careers/ward-leaders#find-your-ward")} />
        <p className="reach-credit">
          Map: <a href="https://github.com/VictorCazanave/svg-maps" rel="noopener">svg-maps</a> after <a href="https://mapsvg.com/maps/nigeria" rel="noopener">MapSVG</a>, <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license">CC BY 4.0</a>.
        </p>
      </Section>
    </>
  );
}
