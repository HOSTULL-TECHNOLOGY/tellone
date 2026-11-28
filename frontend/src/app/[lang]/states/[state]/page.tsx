import Link from "next/link";
import { notFound } from "next/navigation";
import "@/styles/content.css";
import { href, isLocale, type Locale } from "@/lib/i18n";
import { pageMeta, withLocales } from "@/lib/meta";
import { CtaBand, FactList, PageHeader, Section, Sources } from "@/components/ui/Page";
import { stateBySlug, states } from "@/data/states";
import { lgasOf } from "@/data/lgas";
import { StateProjects } from "@/components/participate/LiveProjects";
import "@/styles/participate.css";
import { CONCEPT_NOTE } from "@/data/factsheet";

export const dynamicParams = false;
export function generateStaticParams() {
  return withLocales(states.map((s) => ({ state: s.slug })));
}
const label = (name: string) => (name === "FCT" ? "the Federal Capital Territory" : `${name} State`);
export async function generateMetadata({ params }: { params: Promise<{ lang: string; state: string }> }) {
  const { lang, state } = await params;
  const s = stateBySlug(state);
  if (!s) return {};
  return pageMeta(lang as Locale, `/states/${s.slug}`, `TBH One in ${label(s.name)}`, `TBH One in ${label(s.name)}: ${s.lgas} LGAs, ward and street leaders, projects open for funding and upcoming events.`);
}

export default async function StatePage({ params }: { params: Promise<{ lang: string; state: string }> }) {
  const { lang, state } = await params;
  if (!isLocale(lang)) notFound();
  const s = stateBySlug(state);
  if (!s) notFound();
  const L = (p: string) => href(lang, p);
  const lgas = lgasOf(s.slug);
  return (
    <>
      <PageHeader
        locale={lang}
        crumbs={[{ label: "Campaign Hub", path: "/message" }, { label: "Your State", path: "/states" }, { label: s.name }]}
        title={`TBH One in ${label(s.name)}`}
        answer={`${label(s.name)[0].toUpperCase()}${label(s.name).slice(1)} is in the ${s.zone} zone, with ${s.capital} as its capital and ${s.lgas} Local Government Areas. TBH One organises here through ward and street leaders who run Tell One, Bring One and Help One activity, community projects and village meetings. Join free to connect with the team in your LGA and ward.`}
        updated="2026-10-23"
        actions={
          <>
            <Link href={L("/join")} className="btn btn-primary">
              Join in {s.name}
            </Link>
            <Link href={L("/projects")} className="btn btn-outline">
              Projects to fund
            </Link>
          </>
        }
      />
      <Section id="facts" title="At a glance">
        <FactList
          cols={3}
          items={[
            { label: "Capital", value: s.capital },
            { label: "Geopolitical zone", value: s.zone },
            { label: "Local Government Areas", value: s.lgas },
          ]}
        />
      </Section>
      <Section id="projects" title={`Projects in ${s.name}`} alt>
        <StateProjects
          locale={lang}
          stateSlug={s.slug}
          stateName={s.name}
          emptyAction={
            <>
              Ward leaders can propose one. <Link href={L("/careers/ward-leaders")}>Become a ward leader</Link>.
            </>
          }
        />
      </Section>
      <Section id="events" title={`Events in ${s.name}`}>
        <p>
          Events in {s.name} will be listed here once the events calendar opens. <Link href={L("/events")}>About events</Link>.
        </p>
      </Section>
      <Section id="lgas" title={`All ${s.lgas} LGAs in ${s.name}`} alt>
        <ul className="lga-list" role="list">
          {lgas.map((l) => (
            <li key={l.slug}>
              <Link href={L(`/states/${s.slug}/${l.slug}`)}>{l.name}</Link>
            </li>
          ))}
        </ul>
        <Sources items={[{ label: CONCEPT_NOTE }, { label: "INEC list of Local Government Areas", url: "https://inecnigeria.org/" }]} />
      </Section>
      <CtaBand
        title={`Lead TBH One in ${s.name}`}
        actions={
          <>
            <Link href={L("/careers/ward-leaders")} className="btn btn-primary">
              Become a ward leader
            </Link>
            <Link href={L("/street-leaders")} className="btn btn-outline">
              Become a street leader
            </Link>
          </>
        }
      />
    </>
  );
}
