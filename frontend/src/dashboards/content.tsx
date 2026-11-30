"use client";

import "@/styles/content.css";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Badge, Grid, Panel, type Tone } from "@/components/dashboard/kit";
import { DataTable } from "@/components/ui/DataTable";
import { SelectField, SubmitButton, TextArea, TextField } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { BodyText } from "@/components/content/LiveContent";
import { api, ApiError, errorMessage } from "@/lib/api";
import { LGA_LOAD_ERROR, useLgas } from "@/lib/geo";
import { whenText, type Article, type EventItem } from "@/lib/content";
import { states } from "@/data/states";
import { watTime } from "./common";

/**
 * Content & media (National Command Centre): news articles and events. Everything starts as a draft, can be sent for
 * review, and appears on the website only when someone publishes it. Every step is recorded with who did it.
 */

type Tab = "articles" | "events";
const BASE = "/dashboard/national/content";
const hrefFor = (tab: Tab, id?: number | "new") => `${BASE}?tab=${tab}${id ? `&id=${id}` : ""}`;

const A_STATUS: Record<Article["status"], { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "muted" },
  review: { label: "In review", tone: "warn" },
  published: { label: "Published", tone: "ok" },
  archived: { label: "Archived", tone: "muted" },
};
const E_STATUS: Record<EventItem["status"], { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "muted" },
  review: { label: "In review", tone: "warn" },
  published: { label: "Published", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export function ContentManager() {
  return (
    <Suspense fallback={null}>
      <Manager />
    </Suspense>
  );
}

function Manager() {
  // Follows the address (?tab=…&id=…), so moving between the list and an item works without a full page load.
  const q = useSearchParams();
  const rawId = q.get("id");
  const where: { tab: Tab; id: number | "new" | null } = { tab: q.get("tab") === "events" ? "events" : "articles", id: rawId === "new" ? "new" : rawId && /^\d+$/.test(rawId) ? Number(rawId) : null };
  return (
    <>
      <nav className="cat-filter" aria-label="Content type">
        <Link href={hrefFor("articles")} className="btn btn-sm btn-ghost" aria-current={where.tab === "articles" ? "page" : undefined}>
          News articles
        </Link>
        <Link href={hrefFor("events")} className="btn btn-sm btn-ghost" aria-current={where.tab === "events" ? "page" : undefined}>
          Events
        </Link>
      </nav>
      {where.tab === "articles" ? where.id ? <ArticleEditor key={where.id} id={where.id} /> : <ArticleList /> : where.id ? <EventEditor key={where.id} id={where.id} /> : <EventList />}
    </>
  );
}

/* -------------------------------------------------------------------------------------------------- articles */

type Cat = { value: string; label: string };

function ArticleList() {
  const toast = useToast();
  const [data, setData] = useState<{ articles: Article[]; categories: Cat[]; starter_available: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api<{ articles: Article[]; categories: Cat[]; starter_available: number }>("/admin/articles").then(setData).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);
  const importStarter = async () => {
    setBusy(true);
    try {
      const r = await api<{ added: number }>("/admin/articles/import-starter", { method: "POST" });
      toast(r.added ? `${r.added} draft${r.added === 1 ? "" : "s"} added` : "Nothing new to import");
      load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="News articles" action={<Link href={hrefFor("articles", "new")} className="btn btn-primary btn-sm">New article</Link>}>
      {error && <Notice tone="danger" title="Articles could not be loaded">{error}</Notice>}
      {!data && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {!!data?.starter_available && (
        <Notice tone="info" title={`${data.starter_available} starter draft${data.starter_available === 1 ? "" : "s"} available`}>
          Articles written from the Concept Note earlier in the project. They are added as drafts only: read, correct and approve each one before publishing.{" "}
          <button type="button" className="btn btn-sm btn-outline" onClick={importStarter} disabled={busy} aria-busy={busy}>
            Add them as drafts
          </button>
        </Notice>
      )}
      {data && !data.articles.length && <EmptyState title="No articles yet" text="Write the first article. It stays a draft, visible only here, until someone publishes it." />}
      {!!data?.articles.length && (
        <DataTable
          rows={data.articles}
          rowKey={(a) => String(a.id)}
          caption="All articles, drafts included"
          pageSize={25}
          columns={[
            { key: "title", header: "Title", render: (a) => <Link href={hrefFor("articles", a.id)}>{a.title}</Link>, sortable: true },
            { key: "status", header: "Status", render: (a) => <Badge tone={A_STATUS[a.status].tone}>{A_STATUS[a.status].label}</Badge>, sortable: true },
            { key: "category", header: "Category", render: (a) => a.category_label, sortable: true },
            { key: "published_at", header: "Published", render: (a) => (a.published_at ? watTime(a.published_at) : "—"), sortable: true },
            { key: "updated_at", header: "Last change", render: (a) => watTime(a.updated_at), sortable: true },
          ]}
        />
      )}
    </Panel>
  );
}

type AForm = { title: string; category: string; author: string; summary: string; body: string; sources: string };
const aForm = (a: Article): AForm => ({ title: a.title, category: a.category, author: a.author_name, summary: a.summary, body: a.body ?? "", sources: a.sources ?? "" });

function ArticleEditor({ id }: { id: number | "new" }) {
  const toast = useToast();
  const [cats, setCats] = useState<Cat[]>([]);
  const [a, setA] = useState<Article | null>(null);
  const [f, setF] = useState<AForm>({ title: "", category: "", author: "", summary: "", body: "", sources: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    api<{ categories: Cat[] }>("/articles", { token: null })
      .then((r) => setCats(r.categories))
      .catch(() => undefined);
    if (id === "new") return;
    api<{ article: Article }>(`/admin/articles/${id}`)
      .then((r) => {
        setA(r.article);
        setF(aForm(r.article));
      })
      .catch((e) => setLoadError(e?.status === 404 ? "This article does not exist." : errorMessage(e)));
  }, [id]);
  const up = (k: keyof AForm, v: string) => setF((s) => ({ ...s, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (f.title.trim().length < 5) x.title = "At least 5 characters.";
    if (!f.category) x.category = "Choose a category.";
    if (f.summary.trim().length < 20) x.summary = "At least 20 characters.";
    if (f.body.trim().length < 50) x.body = "At least 50 characters.";
    setErr(x);
    if (Object.keys(x).length) return;
    setBusy("save");
    try {
      const body = { title: f.title.trim(), category: f.category, author_name: f.author.trim() || null, summary: f.summary.trim(), body: f.body.trim(), sources: f.sources.trim() || null };
      const r = a ? await api<{ article: Article }>(`/admin/articles/${a.id}`, { method: "PATCH", body }) : await api<{ article: Article }>("/admin/articles", { method: "POST", body });
      toast(a ? "Article saved" : "Draft created");
      if (a) {
        setA(r.article);
        setF(aForm(r.article)); // the saved text, exactly as the server keeps it
      } else window.location.href = hrefFor("articles", r.article.id);
    } catch (er) {
      setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
    } finally {
      setBusy("");
    }
  };

  const move = async (status: Article["status"], confirmText?: string) => {
    if (!a || (confirmText && !window.confirm(confirmText))) return;
    setBusy(status);
    setErr({});
    try {
      const r = await api<{ article: Article }>(`/admin/articles/${a.id}/status`, { method: "POST", body: { status } });
      setA(r.article);
      toast(`Status: ${A_STATUS[r.article.status].label}`);
    } catch (er) {
      setErr({ status: er instanceof ApiError && er.status === 422 ? (er.fieldErrors().status ?? er.message) : errorMessage(er) });
    } finally {
      setBusy("");
    }
  };

  if (loadError) return <Notice tone="danger" title="Article not available">{loadError}</Notice>;
  if (id !== "new" && !a) return <p className="small muted" aria-busy="true">Loading…</p>;
  const saved = a ? aForm(a) : null;
  const changed = !!saved && (Object.keys(saved) as (keyof AForm)[]).some((k) => f[k].trim() !== saved[k].trim());

  return (
    <>
      <p className="small">
        <Link href={hrefFor("articles")}>← All articles</Link>
        {a?.status === "published" && (
          <>
            {" "}
            · <a href={`/news/view?slug=${encodeURIComponent(a.slug)}`} target="_blank" rel="noopener">See it on the website</a>
          </>
        )}
      </p>
      <Grid>
        <Panel title={a ? "Edit article" : "New article"}>
          <form className="form-grid" noValidate onSubmit={save}>
            {err.form && <Notice tone="danger" title="Not saved">{err.form}</Notice>}
            <TextField label="Title" value={f.title} onChange={(e) => up("title", e.target.value)} error={err.title} required maxLength={150} />
            <div className="form-grid form-grid-2">
              <SelectField label="Category" value={f.category} onChange={(e) => up("category", e.target.value)} options={cats} placeholder={cats.length ? "Choose" : "Loading…"} error={err.category} required />
              <TextField label="Byline (optional)" value={f.author} onChange={(e) => up("author", e.target.value)} placeholder="TBH One Editorial Desk" error={err.author_name} maxLength={100} />
            </div>
            <TextArea label="Summary (shown in the list and under the title)" value={f.summary} onChange={(e) => up("summary", e.target.value)} error={err.summary} required maxLength={300} />
            <TextArea
              label="Article text"
              rows={18}
              value={f.body}
              onChange={(e) => up("body", e.target.value)}
              error={err.body}
              required
              maxLength={60000}
              hint={'Leave an empty line between paragraphs. Start a line with "## " for a heading, "- " for a list item, or "> " for a quote.'}
            />
            <TextArea label="Sources (optional, one per line)" rows={3} value={f.sources} onChange={(e) => up("sources", e.target.value)} error={err.sources} maxLength={3000} hint="For example: INEC timetable — https://inecnigeria.org/…" />
            <SubmitButton busy={busy === "save"}>{a ? "Save changes" : "Create draft"}</SubmitButton>
            {a?.status === "published" && changed && <p className="small muted">This article is live: saving updates the website at once.</p>}
          </form>
        </Panel>
        <div>
          {a && (
            <Panel title="Status">
              <p>
                <Badge tone={A_STATUS[a.status].tone}>{A_STATUS[a.status].label}</Badge>
                {a.published_at && <span className="small muted"> · first published {watTime(a.published_at)}</span>}
              </p>
              {err.status && <Notice tone="danger" title="Status not changed">{err.status}</Notice>}
              {changed && <p className="small muted">Save your changes before changing the status.</p>}
              <div className="form-actions">
                {a.status === "draft" && (
                  <button type="button" className="btn btn-primary" disabled={!!busy || changed} onClick={() => move("review")}>
                    Send for review
                  </button>
                )}
                {(a.status === "draft" || a.status === "review") && (
                  <button type="button" className={a.status === "review" ? "btn btn-primary" : "btn btn-outline"} disabled={!!busy || changed} onClick={() => move("published", `Publish “${a.title}” on the website now?`)}>
                    Publish
                  </button>
                )}
                {a.status === "review" && (
                  <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => move("draft")}>
                    Back to draft
                  </button>
                )}
                {a.status === "published" && (
                  <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => move("archived", "Remove this article from the website? It stays here as archived.")}>
                    Remove from the website
                  </button>
                )}
                {a.status === "archived" && (
                  <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => move("draft")}>
                    Back to draft
                  </button>
                )}
              </div>
              <p className="small muted">Draft and In review are visible only here. Published shows on the News page and the home page. Every change is recorded with your name.</p>
            </Panel>
          )}
          <Panel title="Preview">
            {f.title || f.body ? (
              <article className="article">
                <h2>{f.title || "Title"}</h2>
                {f.summary && <p className="muted">{f.summary}</p>}
                <BodyText text={f.body} />
              </article>
            ) : (
              <p className="small muted">Start typing to see how the article will look.</p>
            )}
          </Panel>
        </div>
      </Grid>
    </>
  );
}

/* ---------------------------------------------------------------------------------------------------- events */

function EventList() {
  const [rows, setRows] = useState<EventItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ events: EventItem[] }>("/admin/events")
      .then((r) => setRows(r.events))
      .catch((e) => setError(errorMessage(e)));
  }, []);
  return (
    <Panel title="Events" action={<Link href={hrefFor("events", "new")} className="btn btn-primary btn-sm">New event</Link>}>
      {error && <Notice tone="danger" title="Events could not be loaded">{error}</Notice>}
      {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {rows && !rows.length && <EmptyState title="No events yet" text="Add the first event. It stays a draft, visible only here, until someone publishes it." />}
      {!!rows?.length && (
        <DataTable
          rows={rows}
          rowKey={(e) => String(e.id)}
          caption="All events, drafts included"
          pageSize={25}
          columns={[
            { key: "title", header: "Event", render: (e) => <Link href={hrefFor("events", e.id)}>{e.title}</Link>, sortable: true },
            { key: "status", header: "Status", render: (e) => <Badge tone={E_STATUS[e.status].tone}>{E_STATUS[e.status].label}</Badge>, sortable: true },
            { key: "starts_at", header: "When (WAT)", render: (e) => whenText(e), value: (e) => e.starts_at, sortable: true },
            { key: "state", header: "Where", render: (e) => [e.venue, e.lga, e.state].filter(Boolean).join(", ") || (e.online_url ? "Online" : "—"), sortable: true },
          ]}
        />
      )}
    </Panel>
  );
}

/** An ISO time as the value of a datetime-local field in Nigerian time (WAT, UTC+1, no daylight saving). */
const toWatInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 3600_000).toISOString().slice(0, 16) : "");

type EForm = { title: string; organiser: string; starts: string; ends: string; venue: string; online: string; state: string; lga: string; summary: string; description: string };
const eForm = (e: EventItem): EForm => ({ title: e.title, organiser: e.organiser, starts: toWatInput(e.starts_at), ends: toWatInput(e.ends_at), venue: e.venue ?? "", online: e.online_url ?? "", state: e.state_slug ?? "", lga: e.lga_slug ?? "", summary: e.summary, description: e.description ?? "" });

function EventEditor({ id }: { id: number | "new" }) {
  const toast = useToast();
  const [ev, setEv] = useState<EventItem | null>(null);
  const [f, setF] = useState<EForm>({ title: "", organiser: "TBH One", starts: "", ends: "", venue: "", online: "", state: "", lga: "", summary: "", description: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const { lgas, status: lgaStatus, options: lgaOptions } = useLgas(f.state);
  useEffect(() => {
    if (id === "new") return;
    api<{ event: EventItem }>(`/admin/events/${id}`)
      .then((r) => {
        setEv(r.event);
        setF(eForm(r.event));
      })
      .catch((e) => setLoadError(e?.status === 404 ? "This event does not exist." : errorMessage(e)));
  }, [id]);
  useEffect(() => {
    if (f.lga && lgas.length && !lgas.some((l) => l.slug === f.lga)) setF((s) => ({ ...s, lga: "" }));
  }, [lgas, f.lga]);
  const up = (k: keyof EForm, v: string) => setF((s) => ({ ...s, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (f.title.trim().length < 5) x.title = "At least 5 characters.";
    if (f.organiser.trim().length < 2) x.organiser = "Who organises it?";
    if (!f.starts) x.starts_at = "Choose the start date and time.";
    if (f.ends && f.starts && f.ends <= f.starts) x.ends_at = "The end must be after the start.";
    if (!f.venue.trim() && !f.online.trim()) x.venue = "Give a place, or an online link below.";
    if (f.online.trim() && !/^https:\/\//.test(f.online.trim())) x.online_url = "Use a full https:// link.";
    if (f.summary.trim().length < 20) x.summary = "At least 20 characters.";
    if (f.description.trim().length < 20) x.description = "At least 20 characters.";
    setErr(x);
    if (Object.keys(x).length) return;
    setBusy("save");
    try {
      const body = {
        title: f.title.trim(), organiser: f.organiser.trim(), starts_at: f.starts, ends_at: f.ends || null, venue: f.venue.trim() || null, online_url: f.online.trim() || null,
        state: f.state || null, lga: f.lga || null, summary: f.summary.trim(), description: f.description.trim(),
      };
      const r = ev ? await api<{ event: EventItem }>(`/admin/events/${ev.id}`, { method: "PATCH", body }) : await api<{ event: EventItem }>("/admin/events", { method: "POST", body });
      toast(ev ? "Event saved" : "Draft created");
      if (ev) {
        setEv(r.event);
        setF(eForm(r.event));
      } else window.location.href = hrefFor("events", r.event.id);
    } catch (er) {
      setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
    } finally {
      setBusy("");
    }
  };

  const move = async (status: EventItem["status"], confirmText?: string) => {
    if (!ev || (confirmText && !window.confirm(confirmText))) return;
    setBusy(status);
    setErr({});
    try {
      const r = await api<{ event: EventItem }>(`/admin/events/${ev.id}/status`, { method: "POST", body: { status } });
      setEv(r.event);
      toast(`Status: ${E_STATUS[r.event.status].label}`);
    } catch (er) {
      setErr({ status: er instanceof ApiError && er.status === 422 ? (er.fieldErrors().status ?? er.message) : errorMessage(er) });
    } finally {
      setBusy("");
    }
  };

  if (loadError) return <Notice tone="danger" title="Event not available">{loadError}</Notice>;
  if (id !== "new" && !ev) return <p className="small muted" aria-busy="true">Loading…</p>;

  return (
    <>
      <p className="small">
        <Link href={hrefFor("events")}>← All events</Link>
        {ev && (ev.status === "published" || ev.status === "cancelled") && (
          <>
            {" "}
            · <a href={`/events/view?slug=${encodeURIComponent(ev.slug)}`} target="_blank" rel="noopener">See it on the website</a>
          </>
        )}
      </p>
      <Grid>
        <Panel title={ev ? "Edit event" : "New event"}>
          <form className="form-grid" noValidate onSubmit={save}>
            {err.form && <Notice tone="danger" title="Not saved">{err.form}</Notice>}
            <TextField label="Title" value={f.title} onChange={(e) => up("title", e.target.value)} error={err.title} required maxLength={150} />
            <div className="form-grid form-grid-2">
              <TextField label="Starts (Nigerian time)" type="datetime-local" value={f.starts} onChange={(e) => up("starts", e.target.value)} error={err.starts_at} required />
              <TextField label="Ends (optional)" type="datetime-local" value={f.ends} onChange={(e) => up("ends", e.target.value)} error={err.ends_at} />
              <TextField label="Venue" value={f.venue} onChange={(e) => up("venue", e.target.value)} error={err.venue} maxLength={150} hint="Leave empty for an online-only event." />
              <TextField label="Online link (optional)" type="url" value={f.online} onChange={(e) => up("online", e.target.value)} error={err.online_url} maxLength={300} placeholder="https://" />
              <SelectField label="State (optional)" value={f.state} onChange={(e) => setF((s) => ({ ...s, state: e.target.value, lga: "" }))} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder="Nationwide or online" error={err.state} />
              <SelectField label="LGA (optional)" value={f.lga} onChange={(e) => up("lga", e.target.value)} options={lgaOptions} placeholder={!f.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Whole state"} disabled={!f.state || lgaStatus === "loading"} error={err.lga ?? (lgaStatus === "error" ? LGA_LOAD_ERROR : undefined)} />
            </div>
            <TextField label="Organiser" value={f.organiser} onChange={(e) => up("organiser", e.target.value)} error={err.organiser} required maxLength={120} hint="For example: TBH One Kano State team." />
            <TextArea label="Summary (shown in the list)" value={f.summary} onChange={(e) => up("summary", e.target.value)} error={err.summary} required maxLength={300} />
            <TextArea label="Details" rows={8} value={f.description} onChange={(e) => up("description", e.target.value)} error={err.description} required maxLength={10000} hint={'What happens, who it is for, what to bring. Same format as articles: an empty line between paragraphs, "- " for a list.'} />
            <SubmitButton busy={busy === "save"}>{ev ? "Save changes" : "Create draft"}</SubmitButton>
          </form>
        </Panel>
        {ev && (
          <Panel title="Status">
            <p>
              <Badge tone={E_STATUS[ev.status].tone}>{E_STATUS[ev.status].label}</Badge>
              {ev.published_at && <span className="small muted"> · first published {watTime(ev.published_at)}</span>}
            </p>
            {err.status && <Notice tone="danger" title="Status not changed">{err.status}</Notice>}
            <div className="form-actions">
              {ev.status === "draft" && (
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => move("review")}>
                  Send for review
                </button>
              )}
              {(ev.status === "draft" || ev.status === "review") && (
                <button type="button" className={ev.status === "review" ? "btn btn-primary" : "btn btn-outline"} disabled={!!busy} onClick={() => move("published", `Publish “${ev.title}” on the website now?`)}>
                  Publish
                </button>
              )}
              {ev.status === "review" && (
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => move("draft")}>
                  Back to draft
                </button>
              )}
              {ev.status === "published" && (
                <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => move("cancelled", "Mark this event as cancelled? It stays on the website, clearly marked as cancelled.")}>
                  Cancel the event
                </button>
              )}
              {ev.status === "published" && (
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => move("draft", "Take this event off the website? It goes back to draft.")}>
                  Unpublish
                </button>
              )}
              {ev.status === "cancelled" && (
                <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => move("published", "Show this event as going ahead again?")}>
                  It is going ahead after all
                </button>
              )}
            </div>
            <p className="small muted">Draft and In review are visible only here. Published shows on the Events page and the home page. A cancelled event stays listed, marked as cancelled, so nobody turns up by mistake.</p>
          </Panel>
        )}
      </Grid>
    </>
  );
}
