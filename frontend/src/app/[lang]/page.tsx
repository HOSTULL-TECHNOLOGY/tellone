import Link from "next/link";
import { Hashtag } from "@/components/ui/Hashtag";
import { notFound } from "next/navigation";
import {
  Award, BadgeCheck, Briefcase, Clapperboard, Gift, GraduationCap, HandHeart, Handshake,
  Images, MapPin, Megaphone, Radio, Shield, ShieldAlert, Smartphone, Store, Tag, Ticket, Tv, Users, Wifi,
} from "lucide-react";
import "@/styles/home.css";
import "@/styles/careers.css";
import "@/styles/content.css";
import "@/styles/participate.css";
import { getDict } from "@/i18n";
import { href, isLocale, type Locale } from "@/lib/i18n";
import { pageMeta } from "@/lib/meta";
import { site, socialLabels } from "@/config/site";
import { timeline, timelineSources } from "@/data/timeline";

import { Hero } from "@/components/home/Hero";
import { CandidatePortrait } from "@/components/CandidatePortrait";
import { VideoCard } from "@/components/home/VideoCard";
import { videos } from "@/data/videos";
import { AppScreens, appScreensCaption } from "@/components/AppScreens";
import { HomeProjects } from "@/components/participate/LiveProjects";
import { HomeEvents, HomeNews } from "@/components/content/LiveContent";
import { PeopleMosaic } from "@/components/PeopleMosaic";
import { peoplePhotos } from "@/data/photos";
import { LiveBlock } from "@/components/home/LiveBlock";
import { ReachExplorer } from "@/components/home/ReachExplorer";
import { states } from "@/data/states";
import { WARD_COUNTS, WARDS_TOTAL } from "@/data/ward-counts";
import { StoreBadges } from "@/components/ui/StoreBadges";
import { JsonLd, organizationLd, websiteLd } from "@/lib/seo";

export const revalidate = 300;

/** Home: canonical and hreflang alternates like every other page; the full title, without the "| TBH One" suffix. */
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getDict(lang);
  return { ...pageMeta(lang, "/", t.meta.homeTitle, t.meta.homeDescription), title: { absolute: t.meta.homeTitle } };
}

function Head({ id, title, intro, action }: { id: string; title: string; intro?: string; action?: React.ReactNode }) {
  return (
    <div className="section-head">
      <div>
        <h2 id={id}>
          {title}
        </h2>
        {intro && <p>{intro}</p>}
      </div>
      {action}
    </div>
  );
}

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const locale = lang as Locale;
  const t = getDict(locale);
  const L = (p: string) => href(locale, p);
  const today = new Date().toISOString().slice(0, 10);
  const benefitIcons = [GraduationCap, Briefcase, Store, Gift, Wifi, Ticket, Tag, Users, Handshake];

  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd()]} />

      {/* 1 — Hero */}
      <Hero t={t} locale={locale} joinHref={L("/join")} fundHref={L("/projects")} frameworkHref={L("/framework")} candidatesHref={L("/candidates")} />

      {/* 1b — Ward leaders: find your ward (INEC's list; no leader counts until they are live) */}
      <section className="cw-homeband band-red" aria-labelledby="cw-band-h">
        <div className="container cw-homeband-row">
          <div>
            <p className="cw-eyebrow cw-eyebrow-inv">Ward leaders: applications open soon</p>
            <h2 id="cw-band-h">{WARDS_TOTAL.toLocaleString("en-NG")} wards. One leader each. Find yours.</h2>
            <p>Most people know their street and market, not their ward. Find yours in 30 seconds, then join free so you are ready to apply when ward leader applications open.</p>
          </div>
          <div className="cw-homeband-ctas">
            <Link href={L("/careers/ward-leaders#find-your-ward")} className="btn btn-lg cw-btn-primary">
              Find your ward
            </Link>
          </div>
        </div>
      </section>

      {/* 2 — Theme song: the sticky player under the header on every page (components/chrome/StickyPlayer) */}

      {/* 3 — Our Belief */}
      <section className="section belief pattern" aria-labelledby="belief-h">
        <div className="container belief-grid">
          <div className="stack">
            <h2 id="belief-h">{t.belief.title}</h2>
            <p className="lead">{t.belief.body}</p>
            <p className="belief-hashtags">
              {site.hashtags.map((h) => (
                <Hashtag key={h} tag={h} />
              ))}
            </p>
            <Link href={L("/belief")} className="btn btn-outline">
              {t.belief.cta}
            </Link>
            <div className="belief-photos" aria-hidden>
              <picture className="belief-photo-main">
                <source type="image/webp" srcSet="/photos/10-market-trader-snacks-480.webp 480w, /photos/10-market-trader-snacks-960.webp 960w" sizes="(min-width: 1024px) 560px, 100vw" />
                <img src="/photos/10-market-trader-snacks.jpg" alt="" width={960} height={600} loading="lazy" decoding="async" />
              </picture>
              <picture className="belief-photo-inset">
                <source type="image/webp" srcSet="/photos/07-elder-village-road-480.webp" />
                <img src="/photos/07-elder-village-road.jpg" alt="" width={480} height={480} loading="lazy" decoding="async" />
              </picture>
            </div>
          </div>
          <figure className="chain" aria-labelledby="chain-cap">
            <figcaption id="chain-cap" className="chain-cap">
              {t.belief.chainTitle}
            </figcaption>
            <div className="chain-body">
              <p className="chain-root">{t.belief.noCorruption}</p>
              <ul role="list">
                {t.belief.chain.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
            <p className="small muted">Source: TBH One Concept Note, Campaign Messaging Direction (October 2026).</p>
          </figure>
        </div>
      </section>

      {/* 3b — Photos of Nigerians: appears when photos are listed in src/data/photos.ts */}
      {peoplePhotos.length > 0 && (
        <section className="section" aria-label="The Nigerians we’re working for">
          <div className="container">
            <PeopleMosaic title="The Nigerians we’re working for" intro="Traders, young graduates, workers, teachers, elders and families: when public money is not stolen, it reaches them." limit={9} />
          </div>
        </section>
      )}

      {/* 4 — Meet the Candidates */}
      <section className="section band-green" aria-labelledby="cand-h">
        <div className="container">
          <Head id="cand-h" title={t.candidates.title} intro={t.candidates.intro} action={<Link href={L("/candidates")}>{t.common.viewAll}</Link>} />
          <div className="cand-grid">
            {[
              { name: "Peter Obi", role: t.candidates.obiRole, bio: t.candidates.obiBio, slug: "peter-obi" as const },
              { name: "Rabiu Musa Kwankwaso", role: t.candidates.kwanRole, bio: t.candidates.kwanBio, slug: "rabiu-musa-kwankwaso" as const },
            ].map((c) => (
              <article key={c.slug} className="cand">
                <CandidatePortrait slug={c.slug} size={320} className="cand-photo" />
                <div className="cand-body">
                  <p className="cand-role">{c.role}</p>
                  <h3 className="cand-name">{c.name}</h3>
                  <p>{c.bio}</p>
                  <div className="cand-actions">
                    <Link href={L(`/candidates/${c.slug}`)} className="btn btn-outline btn-sm">
                      {t.candidates.profile}
                    </Link>
                    <Link href={L("/manifesto")} className="btn btn-ghost btn-sm">
                      {t.candidates.manifesto}
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <p className="small muted cand-source">
            Sources: <a href="https://www.politico.ng/2026/05/31/2027-peter-obi-names-kwankwaso-as-running-mate-after-securing-ndc-ticket/" rel="noopener">Politico.ng, 31 May 2026</a>;{" "}
            <a href="https://en.wikipedia.org/wiki/2027_Nigerian_general_election" rel="noopener">2027 Nigerian general election</a>.
          </p>
        </div>
      </section>

      {/* 5 — T-B-H Framework */}
      <section className="section pattern fw-sec" aria-labelledby="fw-h">
        <div className="container">
          <Head id="fw-h" title={t.framework.title} intro={t.framework.intro} />
          <ol className="tbh-cards" role="list">
            {[
              { letter: "T", kicker: t.framework.tellKicker, title: t.framework.tellTitle, body: t.framework.tellBody, cta: t.framework.tellCta, path: "/diaspora", icon: Megaphone, photo: "/photos/03-young-professional" },
              { letter: "B", kicker: t.framework.bringKicker, title: t.framework.bringTitle, body: t.framework.bringBody, cta: t.framework.bringCta, path: "/join", icon: Users, photo: "/photos/04-nysc-corps-members" },
              { letter: "H", kicker: t.framework.helpKicker, title: t.framework.helpTitle, body: t.framework.helpBody, cta: t.framework.helpCta, path: "/projects", icon: HandHeart, photo: "/photos/08-schoolgirl-classroom" },
            ].map(({ letter, kicker, title, body, cta, path, icon: Icon, photo }) => (
              <li key={letter} className="tbh-card">
                <picture className="tbh-photo">
                  <source type="image/webp" srcSet={`${photo}-480.webp`} />
                  <img src={`${photo}.jpg`} alt="" width={480} height={300} loading="lazy" decoding="async" />
                </picture>
                <span className="tbh-letter" aria-hidden>
                  {letter}
                </span>
                <Icon size={24} aria-hidden className="tbh-icon" />
                <p className="tbh-kicker">{kicker}</p>
                <h3>{title}</h3>
                <p>{body}</p>
                <Link href={L(path)} className="link-arrowless">
                  {cta}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 6 — Live member count */}
      <section className="section band-red" aria-labelledby="live-h">
        <div className="container">
          <Head id="live-h" title={t.live.title} />
          <LiveBlock t={t} joinHref={L("/join")} transparencyHref={L("/transparency")} wardsHref={L("/careers/ward-leaders#find-your-ward")} />
        </div>
      </section>

      {/* 6b — Nigeria, state by state (reference facts only) */}
      <section className="section reach-sec" aria-labelledby="reach-h">
        <div className="container">
          <div className="reach-head">
            <h2 id="reach-h">
              36 states, the FCT, 774 LGAs and {WARDS_TOTAL.toLocaleString("en-NG")} wards. <em>One movement.</em>
            </h2>
            <p>TBH One is organised ward by ward across Nigeria. Click a state to see it, then find your ward.</p>
          </div>
          <ReachExplorer stateHref={Object.fromEntries(states.map((st) => [st.slug, L(`/states/${st.slug}`)]))} wardCounts={WARD_COUNTS} findHref={L("/careers/ward-leaders#find-your-ward")} />
          <p className="reach-credit">
            Map: <a href="https://github.com/VictorCazanave/svg-maps" rel="noopener">svg-maps</a> after <a href="https://mapsvg.com/maps/nigeria" rel="noopener">MapSVG</a>, <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license">CC BY 4.0</a>.
          </p>
        </div>
      </section>

      {/* 7 — Projects & Transparency */}
      <section className="section" aria-labelledby="proj-h">
        <div className="container">
          <Head id="proj-h" title={t.projects.title} intro={t.projects.intro} action={<Link href={L("/transparency")}>{t.projects.transparency}</Link>} />
          <HomeProjects locale={locale} labels={{ raised: t.projects.raised, target: t.projects.target, funders: t.projects.funders, view: t.projects.view, fund: t.projects.fund, prev: "Previous projects", next: "More projects", region: t.projects.title }} />
        </div>
      </section>

      {/* 8 — Election timeline */}
      <section className="section band-green" aria-labelledby="el-h">
        <div className="container">
          <Head id="el-h" title={t.election.title} intro={t.election.intro} action={<Link href={L("/election")}>{t.election.full}</Link>} />
          <ol className="tl" role="list">
            {timeline
              .filter((m) => m.scope === "national")
              .map((m) => {
                const done = (m.end ?? m.date) < today;
                const isNext = !done && timeline.filter((x) => x.scope === "national").find((x) => (x.end ?? x.date) >= today) === m;
                return (
                  <li key={m.date} className={`tl-item${done ? " is-done" : ""}${isNext ? " is-next" : ""}`}>
                    <span className="tl-dot" aria-hidden />
                    <p className="tl-date">{m.dateLabel}</p>
                    <p className="tl-title">{m.title}</p>
                    <p className="sr-only">{done ? t.election.done : t.election.upcoming}</p>
                    {isNext && <span className="chip chip-ok tl-today">{t.election.next}</span>}
                  </li>
                );
              })}
          </ol>
          <p className="small muted">
            {t.election.source}:{" "}
            {timelineSources.slice(0, 3).map((s, i) => (
              <span key={s.url}>
                {i > 0 && "; "}
                <a href={s.url} rel="noopener">
                  {s.label}
                </a>
              </span>
            ))}
            .
          </p>
        </div>
      </section>

      {/* 9 — Events: shown only when the team has published upcoming events */}
      <HomeEvents locale={locale} title={t.events.title} allLabel={t.events.all} />

      {/* 12 — Become a Leader */}
      <section className="section band-green" aria-labelledby="lead-h">
        <div className="container">
          <Head id="lead-h" title={t.leaders.title} />
          <div className="lead-grid">
            <article className="lead-card">
              <BadgeCheck size={28} aria-hidden />
              <h3>{t.leaders.wardTitle}</h3>
              <p>{t.leaders.wardBody}</p>
              <Link href={L("/careers/ward-leaders")} className="btn btn-primary">
                {t.leaders.wardCta}
              </Link>
            </article>
            <article className="lead-card">
              <MapPin size={28} aria-hidden />
              <h3>{t.leaders.streetTitle}</h3>
              <p>{t.leaders.streetBody}</p>
              <Link href={L("/street-leaders")} className="btn btn-primary">
                {t.leaders.streetCta}
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* 13 — Member benefits */}
      <section className="section photo-side photo-side-ben" aria-labelledby="ben-h">
        <div className="container">
          <Head id="ben-h" title={t.benefits.title} intro={t.benefits.intro} action={<Link href={L("/benefits")}>{t.benefits.cta}</Link>} />
          <ul className="ben-list" role="list">
            {t.benefits.items.map((b, i) => {
              const Icon = benefitIcons[i] ?? Gift;
              return (
                <li key={b}>
                  <Icon size={22} aria-hidden />
                  <span>{b}</span>
                </li>
              );
            })}
          </ul>
          <p className="small muted ben-note">
            <Shield size={16} aria-hidden /> {t.benefits.note}
          </p>
        </div>
      </section>

      {/* 16 — Media Hub */}
      <section className="section band-green" aria-labelledby="media-h">
        <div className="container">
          <Head id="media-h" title={t.media.title} intro={t.media.intro} action={<Link href={L("/media")}>{t.media.visit}</Link>} />
          <div className="media-grid">
            <VideoCard video={videos[0]} featured />
            <div className="media-side">
              <Link href={L("/media/theme-song")} className="media-tile">
                <Radio size={22} aria-hidden /> <span>{t.media.themeSong}</span>
              </Link>
              <Link href={L("/media/movies")} className="media-tile">
                <Clapperboard size={22} aria-hidden /> <span>{t.media.movies}</span>
              </Link>
              <Link href={L("/media/tv")} className="media-tile">
                <Tv size={22} aria-hidden /> <span>{t.media.tv}</span>
              </Link>
              <Link href={L("/media/gallery")} className="media-tile">
                <Images size={22} aria-hidden /> <span>{t.media.gallery}</span>
              </Link>
            </div>
            <div className="media-more">
              {videos.slice(1).map((v) => (
                <VideoCard key={v.id} video={v} />
              ))}
            </div>
            <p className="small muted media-note">Videos play from YouTube. TBH One does not own them; each belongs to the channel that published it.</p>
          </div>
        </div>
      </section>

      {/* 17 — News: shown only when articles are published */}
      <HomeNews locale={locale} title={t.news.title} allLabel={t.news.all} />

      {/* 19 — Get the App */}
      <section className="section app-sec" aria-labelledby="app-h">
        <div className="container app">
          <div className="stack">
            <h2 id="app-h">{t.app.title}</h2>
            <p className="lead">{t.app.intro}</p>
            <ul className="app-feats" role="list">
              <li>
                <Smartphone size={20} aria-hidden /> {t.app.f1}
              </li>
              <li>
                <Award size={20} aria-hidden /> {t.app.f2}
              </li>
              <li>
                <Store size={20} aria-hidden /> {t.app.f3}
              </li>
            </ul>
            <StoreBadges t={t.app} appHref={L("/app")} />
          </div>
          <figure className="app-figure">
            <AppScreens screens={["home", "shop"]} />
            <figcaption className="app-caption">{appScreensCaption}</figcaption>
          </figure>
        </div>
      </section>

      {/* 20 — Stay safe */}
      <section className="section safe-sec band-red pattern" aria-labelledby="safe-h">
        <div className="container safe">
          <ShieldAlert size={36} aria-hidden className="safe-icon" />
          <div className="stack">
            <h2 id="safe-h">{t.safe.title}</h2>
            <p className="measure">{t.safe.intro}</p>
            <div className="safe-actions">
              <Link href={L("/verify")} className="btn btn-primary">
                {t.safe.verify}
              </Link>
              <Link href={L("/report")} className="btn btn-outline">
                {t.safe.report}
              </Link>
              <Link href={L("/safeguarding")}>{t.safe.safeguarding}</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 21 — Stay connected */}
      <section className="section band-green" aria-labelledby="con-h">
        <div className="container connect">
          <div className="stack">
            <h2 id="con-h">{t.connect.title}</h2>
            <p className="muted">{t.connect.intro}</p>
            <p className="small muted">Follow {site.handle} on every platform for updates. Check any account claiming to be TBH One on the <Link href={L("/verify")}>Verify page</Link>.</p>
          </div>
          <ul className="connect-links" role="list">
            {(Object.keys(site.social) as (keyof typeof site.social)[])
              .filter((k) => site.social[k])
              .map((k) => (
                <li key={k}>
                  <a href={site.social[k]!} target="_blank" rel="noopener" className="btn btn-outline btn-sm">
                    {socialLabels[k]}
                  </a>
                </li>
              ))}
          </ul>
        </div>
      </section>
    </>
  );
}
