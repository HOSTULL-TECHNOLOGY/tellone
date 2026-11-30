"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SelectField } from "@/components/ui/Form";
import { EmptyState, FactList, Notice } from "@/components/ui/Page";
import { ProjectCarousel } from "@/components/home/ProjectCarousel";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatNaira } from "@/lib/format";
import { href, type Locale } from "@/lib/i18n";
import { states } from "@/data/states";

/** A published project as the API returns it (GET /projects, /projects/{slug}). Drafts are never returned. */
export type ApiProject = {
  id: number;
  slug: string;
  title: string;
  category: string;
  category_label: string | null;
  summary: string;
  status: "published" | "funded" | "delivering" | "delivered" | "closed";
  state: string | null;
  lga: string | null;
  target_naira: number;
  raised_naira: number;
  spent_naira: number;
  published_at: string | null;
  closes_on: string | null;
  updated_at: string | null;
  description?: string;
  contributors?: number;
  updates?: { kind: "update" | "proof"; body: string; created_at: string | null }[];
  spending?: { purpose: string; amount_naira: number; payee_type: "supplier" | "leader" | "other"; released_at: string | null }[];
};

export const PROJECT_STATUS: Record<ApiProject["status"], string> = {
  published: "Open for funding",
  funded: "Fully funded",
  delivering: "Being delivered",
  delivered: "Delivered",
  closed: "Closed",
};
const statusBadge = (s: ApiProject["status"]) => (s === "published" ? "badge-info" : s === "delivered" ? "badge-ok" : "badge-warn");
const place = (p: ApiProject) => [p.lga, p.state].filter(Boolean).join(", ") || "Nationwide";
export const projectHref = (locale: Locale, slug: string) => `${href(locale, "/projects/view")}?slug=${encodeURIComponent(slug)}`;

type ListState = { projects: ApiProject[]; categories: Record<string, string> } | null;

/** Published projects, optionally filtered by state slug and category. */
export function useProjects(filters: { state?: string; category?: string } = {}) {
  const [data, setData] = useState<ListState>(null);
  const [error, setError] = useState("");
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => !!v) as [string, string][]).toString();
  useEffect(() => {
    const ctl = new AbortController();
    setError("");
    api<NonNullable<ListState>>(`/projects${q ? `?${q}` : ""}`, { token: null, signal: ctl.signal })
      .then(setData)
      .catch((e) => {
        if ((e as Error)?.name !== "AbortError") setError(errorMessage(e));
      });
    return () => ctl.abort();
  }, [q]);
  return { data, error };
}

export function ProjectCard({ p, locale }: { p: ApiProject; locale: Locale }) {
  const pct = p.target_naira ? Math.min(100, (p.raised_naira / p.target_naira) * 100) : 0;
  return (
    <article className="pj panel">
      <div className="pj-top">
        <span className="chip">{p.category_label ?? p.category}</span>
        <span className={`badge ${statusBadge(p.status)}`}>{PROJECT_STATUS[p.status]}</span>
      </div>
      <h3>
        <Link href={projectHref(locale, p.slug)}>{p.title}</Link>
      </h3>
      <p className="pj-loc">
        <MapPin size={16} aria-hidden /> {place(p)}
      </p>
      <ProgressBar value={pct} label={`${Math.round(pct)}% funded`} />
      <dl className="pj-figs">
        <div>
          <dt>Raised</dt>
          <dd>{formatNaira(p.raised_naira)}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{formatNaira(p.target_naira)}</dd>
        </div>
      </dl>
      <div className="pj-actions">
        <Link href={projectHref(locale, p.slug)} className="btn btn-sm btn-ghost">
          View project
        </Link>
      </div>
    </article>
  );
}

/** /projects: every published project, filterable by state and category. */
export function ProjectsLive({ locale }: { locale: Locale }) {
  const [state, setState] = useState("");
  const [category, setCategory] = useState("");
  const { data, error } = useProjects({ state, category });
  const categories = data ? Object.entries(data.categories).map(([value, label]) => ({ value, label })) : [];
  return (
    <div>
      <div className="filters">
        <SelectField label="State" value={state} onChange={(e) => setState(e.target.value)} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder="All states" />
        <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)} options={categories} placeholder="All categories" />
      </div>
      {error && <Notice tone="danger" title="Projects could not be loaded">{error}</Notice>}
      {!data && !error && <p className="small muted" aria-busy="true">Loading projects…</p>}
      {data && !data.projects.length && (
        <EmptyState
          title={state || category ? "No projects match these filters" : "No projects are published yet"}
          text={state || category ? "Try another state or category." : "The National team publishes each funding need here with its target, progress and proof of delivery. Check back soon."}
        />
      )}
      {!!data?.projects.length && (
        <ul className="pj-grid" role="list">
          {data.projects.map((p) => (
            <li key={p.id}>
              <ProjectCard p={p} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Real totals for the /projects header. */
export function ProjectsFacts() {
  const { data } = useProjects();
  const open = data?.projects.filter((p) => p.status === "published").length;
  const raised = data?.projects.reduce((n, p) => n + p.raised_naira, 0);
  return (
    <FactList
      cols={1}
      items={[
        { label: "Projects open for funding", value: open ?? "…" },
        { label: "Raised across published projects", value: raised === undefined ? "…" : formatNaira(raised) },
      ]}
    />
  );
}

/** /projects/view?slug=…: one project, loaded from the API (projects are published after the site is built). */
export function ProjectDetail({ locale }: { locale: Locale }) {
  const [p, setP] = useState<ApiProject | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("slug");
    if (!slug) return setMissing(true);
    api<{ project: ApiProject }>(`/projects/${encodeURIComponent(slug)}`, { token: null })
      .then((r) => {
        setP(r.project);
        document.title = `${r.project.title} | TBH One`;
      })
      .catch((e) => (e?.status === 404 ? setMissing(true) : setError(errorMessage(e))));
  }, []);

  if (missing)
    return (
      <EmptyState
        title="Project not found"
        text="This project does not exist or is not published."
        action={
          <Link className="btn btn-primary" href={href(locale, "/projects")}>
            See all projects
          </Link>
        }
      />
    );
  if (error) return <Notice tone="danger" title="This project could not be loaded">{error}</Notice>;
  if (!p) return <p className="small muted" aria-busy="true">Loading project…</p>;

  const pct = p.target_naira ? Math.min(100, (p.raised_naira / p.target_naira) * 100) : 0;
  const updates = p.updates ?? [];
  return (
    <article className="stack-lg">
      <header>
        <p>
          <span className="chip">{p.category_label ?? p.category}</span> <span className={`badge ${statusBadge(p.status)}`}>{PROJECT_STATUS[p.status]}</span>
        </p>
        <h1>{p.title}</h1>
        <p className="lead">{p.summary}</p>
        <p className="pj-loc">
          <MapPin size={16} aria-hidden /> {place(p)}
        </p>
      </header>
      <div className="panel">
        <ProgressBar value={pct} label={`${Math.round(pct)}% funded`} />
        <dl className="pj-figs">
          <div>
            <dt>Raised</dt>
            <dd>{formatNaira(p.raised_naira)}</dd>
          </div>
          <div>
            <dt>Target</dt>
            <dd>{formatNaira(p.target_naira)}</dd>
          </div>
          <div>
            <dt>Spent</dt>
            <dd>{formatNaira(p.spent_naira)}</dd>
          </div>
          <div>
            <dt>Contributions</dt>
            <dd>{p.contributors ?? 0}</dd>
          </div>
          {p.closes_on && (
            <div>
              <dt>Closes</dt>
              <dd>{formatDate(p.closes_on)}</dd>
            </div>
          )}
        </dl>
        <p className="small muted">Only money that has been received, or cleared after checks, is counted. Spent is money paid out after a second person approved it.</p>
      </div>
      <section>
        <h2>About this project</h2>
        <div className="prose" style={{ whiteSpace: "pre-line" }}>
          {p.description}
        </div>
      </section>
      {!!p.spending?.length && (
        <section>
          <h2>Where the money went</h2>
          <ul className="rowlist" role="list">
            {p.spending.map((s, i) => (
              <li key={i}>
                <div>
                  <strong>{formatNaira(s.amount_naira)}</strong> · {s.purpose}
                  <p className="small muted" style={{ margin: "4px 0 0" }}>
                    Paid to a {s.payee_type === "supplier" ? "supplier" : s.payee_type === "leader" ? "field leader" : "payee"}
                    {s.released_at ? ` on ${formatDate(s.released_at)}` : ""}. Approved by a second person; the invoice is kept by the finance team.
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>Updates and proof of delivery</h2>
        {updates.length ? (
          <ul className="rowlist" role="list">
            {updates.map((u, i) => (
              <li key={i}>
                <div>
                  <span className={`badge ${u.kind === "proof" ? "badge-ok" : "badge-muted"}`}>{u.kind === "proof" ? "Proof of delivery" : "Update"}</span> <span className="small muted">{u.created_at ? formatDate(u.created_at) : ""}</span>
                  <p style={{ whiteSpace: "pre-line" }}>{u.body}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No updates yet.</p>
        )}
      </section>
      <section id="fund">
        <h2>Fund this project</h2>
        <Notice tone="info" title="Online contributions open soon">
          Card, bank transfer and USSD payments through a licensed Nigerian payment provider are being set up. Every contribution will be recorded against a named contributor and shown in this project&apos;s progress.
        </Notice>
      </section>
    </article>
  );
}

/** Homepage carousel with the real published projects. */
export function HomeProjects({ locale, labels }: { locale: Locale; labels: Parameters<typeof ProjectCarousel>[0]["labels"] }) {
  const { data, error } = useProjects();
  if (error) return null;
  if (!data) return <p className="small muted" aria-busy="true">Loading projects…</p>;
  if (!data.projects.length)
    return (
      <p className="muted">
        No projects are published yet. Every funding need will appear here with its target, progress and proof of delivery. <Link href={href(locale, "/transparency")}>How the money is reported</Link>.
      </p>
    );
  return (
    <ProjectCarousel
      items={data.projects.map((p) => ({
        slug: p.slug,
        title: p.title,
        category: p.category_label ?? p.category,
        place: place(p),
        raised: p.raised_naira,
        target: p.target_naira,
        funders: p.contributors ?? 0,
        statusLabel: PROJECT_STATUS[p.status],
        open: p.status === "published",
      }))}
      hrefFor={Object.fromEntries(data.projects.map((p) => [p.slug, projectHref(locale, p.slug)]))}
      labels={labels}
    />
  );
}

/** State pages: the published projects in one state. */
export function StateProjects({ locale, stateSlug, stateName, emptyAction }: { locale: Locale; stateSlug: string; stateName: string; emptyAction?: React.ReactNode }) {
  const { data, error } = useProjects({ state: stateSlug });
  if (error) return <p className="muted">Projects could not be loaded right now.</p>;
  if (!data) return <p className="small muted" aria-busy="true">Loading projects…</p>;
  if (!data.projects.length)
    return (
      <p className="muted">
        No projects are published for {stateName} yet. {emptyAction}
      </p>
    );
  return (
    <ul className="pj-grid" role="list">
      {data.projects.map((p) => (
        <li key={p.id}>
          <ProjectCard p={p} locale={locale} />
        </li>
      ))}
    </ul>
  );
}
