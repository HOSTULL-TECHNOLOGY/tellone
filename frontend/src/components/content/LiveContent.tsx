"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, CalendarPlus, ExternalLink, MapPin, Newspaper, Users } from "lucide-react";
import { EmptyState, Notice, Sources } from "@/components/ui/Page";
import { api, errorMessage } from "@/lib/api";
import { href, type Locale } from "@/lib/i18n";
import { site } from "@/config/site";
import { states } from "@/data/states";
import { icsDataUri, parseBody, parseSources, placeText, pubDate, watDate, watMonth, whenText, type Article, type EventItem } from "@/lib/content";

/**
 * Public news and events, loaded from the API in the browser: they are published from the dashboard after the site
 * is built. Only published items are ever returned. One page each for an article and an event (?slug=).
 */

const articleHref = (locale: Locale, slug: string) => href(locale, `/news/view?slug=${encodeURIComponent(slug)}`);
const eventHref = (locale: Locale, slug: string) => href(locale, `/events/view?slug=${encodeURIComponent(slug)}`);
const absolute = (path: string) => `https://${site.domain}${path}`;

function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (path === null) return;
    setData(null);
    setError("");
    setMissing(false);
    api<T>(path, { token: null })
      .then(setData)
      .catch((e) => (e?.status === 404 ? setMissing(true) : setError(errorMessage(e))));
  }, [path]);
  return { data, error, missing };
}

/** Renders the article text (headings, paragraphs, lists, quotes). React escapes everything: no HTML is interpreted. */
export function BodyText({ text }: { text: string }) {
  return (
    <div className="prose">
      {parseBody(text).map((b, i) =>
        b.h ? (
          <h2 key={i}>{b.h}</h2>
        ) : b.list ? (
          <ul key={i}>
            {b.list.map((x, j) => (
              <li key={j}>{x}</li>
            ))}
          </ul>
        ) : b.quote ? (
          <blockquote key={i}>{b.quote}</blockquote>
        ) : (
          <p key={i}>{b.p}</p>
        ),
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------ news */

export function NewsLive({ locale }: { locale: Locale }) {
  const { data, error } = useLoad<{ articles: Article[]; categories: { value: string; label: string }[] }>("/articles");
  const [cat, setCat] = useState<string | null>(null);
  if (error) return <Notice tone="danger" title="The news could not be loaded">{error}</Notice>;
  if (!data) return <p className="small muted" aria-busy="true">Loading articles…</p>;
  if (!data.articles.length)
    return (
      <EmptyState
        icon={<Newspaper size={32} aria-hidden />}
        title="No articles published yet"
        text="Articles from the TBH One editorial team appear here as soon as they are published, each with its sources."
        action={
          <Link className="btn btn-primary" href={href(locale, "/answers")}>
            Read the answers page
          </Link>
        }
      />
    );
  const used = data.categories.filter((c) => data.articles.some((a) => a.category === c.value));
  const shown = cat ? data.articles.filter((a) => a.category === cat) : data.articles;
  return (
    <>
      {used.length > 1 && (
        <div className="cat-filter" role="group" aria-label="Filter by category">
          <button type="button" className="btn btn-sm btn-ghost" aria-pressed={cat === null} onClick={() => setCat(null)}>
            All
          </button>
          {used.map((c) => (
            <button key={c.value} type="button" className="btn btn-sm btn-ghost" aria-pressed={cat === c.value} onClick={() => setCat(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {shown.length} articles shown
      </p>
      <ul className="news-list" role="list">
        {shown.map((a) => (
          <li key={a.slug} className="news-row news-row-noart">
            <div>
              <p className="article-meta" style={{ margin: "0 0 6px" }}>
                <span className="chip">{a.category_label}</span>
                {a.published_at && <time dateTime={a.published_at}>{pubDate(a.published_at)}</time>}
              </p>
              <h2>
                <Link href={articleHref(locale, a.slug)}>{a.title}</Link>
              </h2>
              <p className="muted" style={{ margin: "6px 0 0" }}>
                {a.summary}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ArticleDetail({ locale }: { locale: Locale }) {
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => setSlug(new URLSearchParams(window.location.search).get("slug") ?? ""), []);
  const { data, error, missing } = useLoad<{ article: Article }>(slug ? `/articles/${encodeURIComponent(slug)}` : null);
  const more = useLoad<{ articles: Article[] }>(data ? "/articles?limit=6" : null);
  useEffect(() => {
    if (data) document.title = `${data.article.title} | TBH One`;
  }, [data]);
  if (slug === "" || missing)
    return (
      <EmptyState
        title="Article not found"
        text="This article does not exist or is not published."
        action={
          <Link className="btn btn-primary" href={href(locale, "/news")}>
            All news
          </Link>
        }
      />
    );
  if (error) return <Notice tone="danger" title="This article could not be loaded">{error}</Notice>;
  if (!data) return <p className="small muted" aria-busy="true">Loading article…</p>;
  const a = data.article;
  const others = (more.data?.articles ?? []).filter((x) => x.slug !== a.slug).slice(0, 5);
  return (
    <article className="article">
      <p className="article-meta">
        <span className="chip">{a.category_label}</span>
        <span>By {a.author_name}</span>
        {a.published_at && <time dateTime={a.published_at}>Published {pubDate(a.published_at)}</time>}
      </p>
      <h1 className="article-title">{a.title}</h1>
      <p className="lead">{a.summary}</p>
      <BodyText text={a.body ?? ""} />
      {parseSources(a.sources).length > 0 && <Sources items={parseSources(a.sources)} />}
      <p className="small muted">
        Spotted an error? Read our <Link href={href(locale, "/editorial-policy")}>corrections policy</Link> and <Link href={href(locale, "/contact")}>tell us</Link>.
      </p>
      {others.length > 0 && (
        <section aria-labelledby="more-news">
          <h2 id="more-news">More from TBH One</h2>
          <ul className="q-list" role="list">
            {others.map((m) => (
              <li key={m.slug}>
                <Link href={articleHref(locale, m.slug)}>
                  <span>{m.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

/* ---------------------------------------------------------------------------------------------------- events */

export function EventRows({ locale, list }: { locale: Locale; list: EventItem[] }) {
  return (
    <ul className="evl" role="list">
      {list.map((e) => (
        <li key={e.slug} className="evl-item">
          <div className="evl-date" aria-hidden>
            <span>{watMonth(e.starts_at)}</span>
            <strong>{watDate(e.starts_at)}</strong>
          </div>
          <div className="evl-body">
            <span className="chip">{e.status === "cancelled" ? "Cancelled" : e.organiser}</span>
            <h3>
              <Link href={eventHref(locale, e.slug)}>{e.title}</Link>
            </h3>
            <p className="evl-meta">
              <CalendarDays size={16} aria-hidden /> {whenText(e)}
            </p>
            {placeText(e) && (
              <p className="evl-meta">
                <MapPin size={16} aria-hidden /> {placeText(e)}
              </p>
            )}
          </div>
          <div className="evl-actions">
            {e.status !== "cancelled" && (
              <a href={icsDataUri(e, absolute(eventHref(locale, e.slug)))} download={`${e.slug}.ics`} className="btn btn-sm btn-ghost">
                <CalendarPlus size={16} aria-hidden /> Add to calendar
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function EventsLive({ locale }: { locale: Locale }) {
  const [when, setWhen] = useState<"upcoming" | "past">("upcoming");
  const [state, setState] = useState("");
  const q = `/events?when=${when}${state ? `&state=${encodeURIComponent(state)}` : ""}`;
  const { data, error } = useLoad<{ events: EventItem[] }>(q);
  return (
    <>
      <div className="filters" role="search" aria-label="Filter events">
        <div className="cat-filter" role="group" aria-label="Upcoming or past">
          <button type="button" className="btn btn-sm btn-ghost" aria-pressed={when === "upcoming"} onClick={() => setWhen("upcoming")}>
            Upcoming
          </button>
          <button type="button" className="btn btn-sm btn-ghost" aria-pressed={when === "past"} onClick={() => setWhen("past")}>
            Past
          </button>
        </div>
        <div className="field">
          <label htmlFor="ev-state">State</label>
          <select id="ev-state" className="input" value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">All states and online</option>
            {states.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error && <Notice tone="danger" title="Events could not be loaded">{error}</Notice>}
      {!data && !error && <p className="small muted" aria-busy="true">Loading events…</p>}
      {data && !data.events.length && (
        <EmptyState
          icon={<CalendarDays size={32} aria-hidden />}
          title={when === "upcoming" ? "No upcoming events listed yet" : "No past events"}
          text={when === "upcoming" ? "Village meetings, trainings and online calls are listed here once the TBH One team publishes them, with a reminder you can add to your calendar." : "Events appear here after they have taken place."}
          action={
            state ? (
              <button type="button" className="btn btn-ghost" onClick={() => setState("")}>
                Show all states
              </button>
            ) : undefined
          }
        />
      )}
      {data && data.events.length > 0 && (
        <>
          <p className="small muted" aria-live="polite">
            {data.events.length} event{data.events.length === 1 ? "" : "s"}. All times are Nigerian time (WAT).
          </p>
          <EventRows locale={locale} list={data.events} />
        </>
      )}
    </>
  );
}

export function EventDetail({ locale }: { locale: Locale }) {
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => setSlug(new URLSearchParams(window.location.search).get("slug") ?? ""), []);
  const { data, error, missing } = useLoad<{ event: EventItem }>(slug ? `/events/${encodeURIComponent(slug)}` : null);
  useEffect(() => {
    if (data) document.title = `${data.event.title} | TBH One`;
  }, [data]);
  if (slug === "" || missing)
    return (
      <EmptyState
        title="Event not found"
        text="This event does not exist or is not published."
        action={
          <Link className="btn btn-primary" href={href(locale, "/events")}>
            All events
          </Link>
        }
      />
    );
  if (error) return <Notice tone="danger" title="This event could not be loaded">{error}</Notice>;
  if (!data) return <p className="small muted" aria-busy="true">Loading event…</p>;
  const e = data.event;
  const past = new Date(e.ends_at ?? e.starts_at).getTime() < Date.now();
  return (
    <article className="article">
      <h1 className="article-title">{e.title}</h1>
      {e.status === "cancelled" && (
        <Notice tone="warn" title="This event is cancelled">
          It will not take place as planned. Follow TBH One for any new date.
        </Notice>
      )}
      {past && e.status !== "cancelled" && <Notice tone="info" title="This event has taken place">It stays listed for the record.</Notice>}
      <p className="lead">{e.summary}</p>
      <ul className="ev-facts" role="list">
        <li>
          <CalendarDays size={18} aria-hidden /> <span>{whenText(e)}</span>
        </li>
        {placeText(e) && (
          <li>
            <MapPin size={18} aria-hidden /> <span>{placeText(e)}</span>
          </li>
        )}
        {e.online_url && (
          <li>
            <ExternalLink size={18} aria-hidden />{" "}
            <a href={e.online_url} target="_blank" rel="noopener nofollow">
              Join online
            </a>
          </li>
        )}
        <li>
          <Users size={18} aria-hidden /> <span>Organised by {e.organiser}</span>
        </li>
      </ul>
      {!past && e.status !== "cancelled" && (
        <p>
          <a href={icsDataUri(e, absolute(eventHref(locale, e.slug)))} download={`${e.slug}.ics`} className="btn btn-primary">
            <CalendarPlus size={18} aria-hidden /> Add to calendar
          </a>
        </p>
      )}
      <BodyText text={e.description ?? ""} />
      <p className="small muted">
        Check that any event claiming to be TBH One is listed here, or on the <Link href={href(locale, "/verify")}>Verify page</Link>. TBH One never asks for money at the door or for your PVC.
      </p>
    </article>
  );
}

/* ------------------------------------------------------------------------- home page: shown only when there is content */

export function HomeNews({ locale, title, allLabel }: { locale: Locale; title: string; allLabel: string }) {
  const { data } = useLoad<{ articles: Article[] }>("/articles?limit=3");
  if (!data?.articles.length) return null;
  return (
    <section className="section" aria-labelledby="news-h">
      <div className="container">
        <div className="section-head">
          <div>
            <h2 id="news-h">{title}</h2>
          </div>
          <Link href={href(locale, "/news")}>{allLabel}</Link>
        </div>
        <ul className="news-list" role="list">
          {data.articles.map((a) => (
            <li key={a.slug} className="news-row news-row-noart">
              <div>
                <p className="article-meta" style={{ margin: "0 0 6px" }}>
                  <span className="chip">{a.category_label}</span>
                  {a.published_at && <time dateTime={a.published_at}>{pubDate(a.published_at)}</time>}
                </p>
                <h3>
                  <Link href={articleHref(locale, a.slug)}>{a.title}</Link>
                </h3>
                <p className="muted" style={{ margin: "6px 0 0" }}>
                  {a.summary}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function HomeEvents({ locale, title, allLabel }: { locale: Locale; title: string; allLabel: string }) {
  const { data } = useLoad<{ events: EventItem[] }>("/events?limit=3");
  const list = data?.events.filter((e) => e.status !== "cancelled") ?? [];
  if (!list.length) return null;
  return (
    <section className="section" aria-labelledby="ev-h">
      <div className="container">
        <div className="section-head">
          <div>
            <h2 id="ev-h">{title}</h2>
          </div>
          <Link href={href(locale, "/events")}>{allLabel}</Link>
        </div>
        <EventRows locale={locale} list={list} />
      </div>
    </section>
  );
}
