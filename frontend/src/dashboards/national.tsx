"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard/Shell";
import { Badge, Grid, Kpis, Panel, type Tone } from "@/components/dashboard/kit";
import { DataTable } from "@/components/ui/DataTable";
import { SelectField, SubmitButton, TextArea, TextField } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { RoleApplicationsQueue, usePendingApplications } from "@/components/staff/RoleApplicationsQueue";
import { TransparencyReport } from "@/components/content/TransparencyLive";
import { api, ApiError, errorMessage } from "@/lib/api";
import { LGA_LOAD_ERROR, useLgas } from "@/lib/geo";
import { states } from "@/data/states";
import { roles as allRoles } from "@/data/roles";
import { naira, watTime } from "./common";
import { SectionComingSoon } from "./pending";
import { ContentManager } from "./content";
import { NationalMap } from "./national-map";
import { NationalCalendar } from "./national-calendar";

/** National Command Centre (NC-1, NC-3, NC-4, NC-8, NC-10, Content & media) on the TBH One API. Other sections are not connected yet. */
export default function NationalDashboard({ section }: { section: string }) {
  return (
    <DashboardShell role="national" section={section}>
      {() => {
        switch (section) {
          case "funding":
            return (
              <Panel title="Funding & spend">
                <TransparencyReport />
              </Panel>
            );
          case "pipeline":
            return <Pipeline />;
          case "publisher":
            return <Publisher />;
          case "users":
            return <UsersAndRoles />;
          case "content":
            return <ContentManager />;
          case "map":
            return <NationalMap />;
          case "calendar":
            return <NationalCalendar />;
          case "overview":
            return <Scorecard />;
          default:
            return <SectionComingSoon role="national" title={allRoles.find((r) => r.key === "national")?.sections.find((s) => s.slug === section)?.label ?? "Coming soon"} />;
        }
      }}
    </DashboardShell>
  );
}

type AdminProject = {
  id: number;
  slug: string;
  title: string;
  category: string;
  category_label: string | null;
  summary: string;
  description: string;
  status: "draft" | "published" | "funded" | "delivering" | "delivered" | "closed";
  state: string | null;
  lga: string | null;
  target_naira: number;
  raised_naira: number;
  closes_on: string | null;
  published_at: string | null;
  updated_at: string | null;
  contributors: number;
  updates: { kind: "update" | "proof"; body: string; created_at: string | null }[];
};
const P_STATUS: Record<AdminProject["status"], { label: string; tone: Tone }> = {
  draft: { label: "Draft (not public)", tone: "muted" },
  published: { label: "Open for funding", tone: "info" },
  funded: { label: "Fully funded", tone: "ok" },
  delivering: { label: "Being delivered", tone: "warn" },
  delivered: { label: "Delivered", tone: "ok" },
  closed: { label: "Closed", tone: "muted" },
};
const publisherHref = (id?: number) => `/dashboard/national/publisher${id ? `?id=${id}` : ""}`;

function useAdminProjects() {
  const [rows, setRows] = useState<AdminProject[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<{ projects: AdminProject[] }>("/admin/projects")
      .then((r) => setRows(r.projects))
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);
  return { rows, error, load };
}

/* NC-1: real figures only */
function Scorecard() {
  const pending = usePendingApplications();
  const { rows } = useAdminProjects();
  const [members, setMembers] = useState<{ total: number; joined_today: number } | null>(null);
  const [month, setMonth] = useState<{ income_naira: number } | null>(null);
  useEffect(() => {
    api<{ total: number; joined_today: number }>("/stats/members", { token: null }).then(setMembers).catch(() => undefined);
    api<{ income_naira: number }>("/transparency/summary", { token: null }).then(setMonth).catch(() => undefined);
  }, []);
  const live = rows?.filter((p) => p.status !== "draft" && p.status !== "closed").length;
  const drafts = rows?.filter((p) => p.status === "draft").length;
  return (
    <>
      <Kpis
        items={[
          { label: "Members", value: members ? members.total.toLocaleString("en-NG") : "…", sub: members ? `${members.joined_today.toLocaleString("en-NG")} joined today` : undefined },
          { label: "Role applications waiting", value: pending ?? "…", tone: pending ? "warn" : undefined },
          { label: "Projects live", value: live ?? "…", sub: drafts ? `${drafts} draft${drafts === 1 ? "" : "s"}` : undefined },
          { label: "Money received this month", value: month ? naira(month.income_naira) : "…" },
        ]}
      />
      <Grid>
        <Panel title="Waiting for you" action={<Link href="/dashboard/national/users">Users & roles</Link>}>
          <p>{pending === null ? "…" : pending ? `${pending} role application${pending === 1 ? " is" : "s are"} waiting for a decision.` : "No role applications are waiting."}</p>
        </Panel>
        <Panel title="Projects" action={<Link href={publisherHref()}>New project</Link>}>
          <p>Create a project as a draft, check it, then publish it. Only published projects are shown on the website.</p>
          <Link href="/dashboard/national/pipeline" className="btn btn-outline btn-sm">
            Project pipeline
          </Link>
        </Panel>
      </Grid>
    </>
  );
}

/* NC-4 */
function Pipeline() {
  const { rows, error } = useAdminProjects();
  return (
    <Panel title="Project pipeline" action={<Link href={publisherHref()} className="btn btn-primary btn-sm">New project</Link>}>
      {error && <Notice tone="danger" title="Projects could not be loaded">{error}</Notice>}
      {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {rows && !rows.length && <EmptyState title="No projects yet" text="Create the first project in the publisher." />}
      {!!rows?.length && (
        <DataTable
          rows={rows}
          rowKey={(p) => String(p.id)}
          caption="All projects, drafts included"
          pageSize={25}
          columns={[
            { key: "title", header: "Project", render: (p) => <Link href={publisherHref(p.id)}>{p.title}</Link>, sortable: true },
            { key: "status", header: "Status", render: (p) => <Badge tone={P_STATUS[p.status].tone}>{P_STATUS[p.status].label}</Badge>, sortable: true },
            { key: "category", header: "Category", render: (p) => p.category_label ?? p.category, sortable: true },
            { key: "state", header: "Where", render: (p) => [p.lga, p.state].filter(Boolean).join(", ") || "Nationwide", sortable: true },
            { key: "raised", header: "Raised / target", render: (p) => `${naira(p.raised_naira)} / ${naira(p.target_naira)}`, value: (p) => p.raised_naira, align: "right", sortable: true },
            { key: "updated_at", header: "Updated", render: (p) => watTime(p.updated_at), sortable: true },
          ]}
        />
      )}
    </Panel>
  );
}

const STATUS_STEPS: AdminProject["status"][] = ["draft", "published", "funded", "delivering", "delivered", "closed"];

/* NC-8: create a project, or edit the one in ?id= */
function Publisher() {
  const [id, setId] = useState<number | null | undefined>(undefined);
  const [categories, setCategories] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("id");
    setId(v && /^\d+$/.test(v) ? Number(v) : null);
    api<{ categories: Record<string, string> }>("/projects", { token: null })
      .then((r) => setCategories(Object.entries(r.categories).map(([value, label]) => ({ value, label }))))
      .catch(() => undefined);
  }, []);
  if (id === undefined) return null;
  return id ? <EditProject id={id} categories={categories} /> : <ProjectForm categories={categories} />;
}

type Form = { title: string; category: string; summary: string; description: string; state: string; lga: string; target: string; closes: string };
const emptyForm: Form = { title: "", category: "", summary: "", description: "", state: "", lga: "", target: "", closes: "" };

function ProjectForm({ categories, project, onSaved }: { categories: { value: string; label: string }[]; project?: AdminProject; onSaved?: (p: AdminProject) => void }) {
  const toast = useToast();
  const slugOf = (name: string | null) => states.find((s) => s.name === name)?.slug ?? "";
  const [f, setF] = useState<Form>(
    project
      ? { title: project.title, category: project.category, summary: project.summary, description: project.description, state: slugOf(project.state), lga: "", target: String(project.target_naira), closes: project.closes_on ?? "" }
      : emptyForm,
  );
  const { lgas, status: lgaStatus, options: lgaOptions } = useLgas(f.state);
  // An existing project's LGA comes back as a name: match it once the state's list has loaded.
  useEffect(() => {
    if (project?.lga && !f.lga && lgas.length) {
      const m = lgas.find((l) => l.name === project.lga);
      if (m) setF((s) => ({ ...s, lga: m.slug }));
    }
  }, [lgas, project, f.lga]);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const up = (k: keyof Form, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <Panel title={project ? "Edit project" : "New project"}>
      <form
        className="form-grid"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const x: Record<string, string> = {};
          if (f.title.trim().length < 5) x.title = "At least 5 characters.";
          if (!f.category) x.category = "Choose a category.";
          if (f.summary.trim().length < 20) x.summary = "At least 20 characters.";
          if (f.description.trim().length < 20) x.description = "At least 20 characters.";
          if (!/^\d+$/.test(f.target) || Number(f.target) < 1000) x.target_naira = "Enter the target in naira (at least ₦1,000).";
          setErr(x);
          if (Object.keys(x).length) return;
          setBusy(true);
          try {
            const body = { title: f.title.trim(), category: f.category, summary: f.summary.trim(), description: f.description.trim(), state: f.state || null, lga: f.lga || null, target_naira: Number(f.target), closes_on: f.closes || null };
            const r = project
              ? await api<{ project: AdminProject }>(`/admin/projects/${project.id}`, { method: "PATCH", body })
              : await api<{ project: AdminProject }>("/admin/projects", { method: "POST", body });
            toast(project ? "Project saved" : "Draft created");
            if (onSaved) onSaved(r.project);
            else window.location.href = publisherHref(r.project.id);
          } catch (er) {
            setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {err.form && <Notice tone="danger" title="Not saved">{err.form}</Notice>}
        <TextField label="Title" value={f.title} onChange={(e) => up("title", e.target.value)} error={err.title} required maxLength={150} />
        <div className="form-grid form-grid-2">
          <SelectField label="Category" value={f.category} onChange={(e) => up("category", e.target.value)} options={categories} placeholder={categories.length ? "Choose" : "Loading…"} error={err.category} required />
          <TextField label="Target (₦)" inputMode="numeric" value={f.target} onChange={(e) => up("target", e.target.value.replace(/\D/g, ""))} error={err.target_naira} required />
          <SelectField label="State (optional)" value={f.state} onChange={(e) => setF((s) => ({ ...s, state: e.target.value, lga: "" }))} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder="Nationwide" error={err.state} />
          <SelectField label="LGA (optional)" value={f.lga} onChange={(e) => up("lga", e.target.value)} options={lgaOptions} placeholder={!f.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Whole state"} disabled={!f.state || lgaStatus === "loading"} error={err.lga ?? (lgaStatus === "error" ? LGA_LOAD_ERROR : undefined)} />
          <TextField label="Closes on (optional)" type="date" value={f.closes} onChange={(e) => up("closes", e.target.value)} error={err.closes_on} />
        </div>
        <TextArea label="Summary (shown on the project card)" value={f.summary} onChange={(e) => up("summary", e.target.value)} error={err.summary} required maxLength={300} />
        <TextArea label="Description" value={f.description} onChange={(e) => up("description", e.target.value)} error={err.description} required maxLength={10000} hint="What the money pays for, who delivers it and how delivery will be proved." />
        <SubmitButton busy={busy}>{project ? "Save changes" : "Create draft"}</SubmitButton>
      </form>
    </Panel>
  );
}

function EditProject({ id, categories }: { id: number; categories: { value: string; label: string }[] }) {
  const toast = useToast();
  const [p, setP] = useState<AdminProject | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState<"update" | "proof">("update");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  useEffect(() => {
    api<{ projects: AdminProject[] }>("/admin/projects")
      .then((r) => {
        const found = r.projects.find((x) => x.id === id);
        if (found) setP(found);
        else setError("This project does not exist.");
      })
      .catch((e) => setError(errorMessage(e)));
  }, [id]);
  if (error) return <Notice tone="danger" title="Project not available">{error}</Notice>;
  if (!p) return <p className="small muted" aria-busy="true">Loading…</p>;
  return (
    <>
      <p className="small">
        <Link href="/dashboard/national/pipeline">← Project pipeline</Link>
        {p.status !== "draft" && (
          <>
            {" "}
            · <a href={`/projects/view?slug=${encodeURIComponent(p.slug)}`} target="_blank" rel="noopener">See it on the website</a>
          </>
        )}
      </p>
      <Kpis
        items={[
          { label: "Status", value: <Badge tone={P_STATUS[p.status].tone}>{P_STATUS[p.status].label}</Badge> },
          { label: "Raised", value: naira(p.raised_naira), sub: `of ${naira(p.target_naira)}` },
          { label: "Contributions", value: p.contributors },
          { label: "Published", value: watTime(p.published_at) },
        ]}
      />
      <Grid>
        <ProjectForm key={p.updated_at ?? ""} categories={categories} project={p} onSaved={setP} />
        <div>
          <Panel title="Status">
            <form
              className="form-grid"
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (!status) return setErr({ status: "Choose the new status." });
                setBusy("status");
                setErr({});
                try {
                  const r = await api<{ project: AdminProject }>(`/admin/projects/${p.id}/status`, { method: "POST", body: { status } });
                  setP(r.project);
                  setStatus("");
                  toast(`Status: ${P_STATUS[r.project.status].label}`);
                } catch (er) {
                  setErr(er instanceof ApiError && er.status === 422 ? { status: er.fieldErrors().status ?? er.message } : { status: errorMessage(er) });
                } finally {
                  setBusy("");
                }
              }}
            >
              <SelectField label="Change status" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_STEPS.filter((s) => s !== p.status).map((s) => ({ value: s, label: P_STATUS[s].label }))} placeholder="Choose" error={err.status} hint="Publishing shows the project on the website. 'Delivered' needs a proof-of-delivery update first." />
              <SubmitButton busy={busy === "status"}>Save status</SubmitButton>
            </form>
          </Panel>
          <Panel title="Post an update">
            <form
              className="form-grid"
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (body.trim().length < 10) return setErr({ body: "At least 10 characters." });
                setBusy("update");
                setErr({});
                try {
                  const r = await api<{ project: AdminProject }>(`/admin/projects/${p.id}/updates`, { method: "POST", body: { kind, body: body.trim() } });
                  setP(r.project);
                  setBody("");
                  toast(kind === "proof" ? "Proof of delivery posted" : "Update posted");
                } catch (er) {
                  setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { body: errorMessage(er) });
                } finally {
                  setBusy("");
                }
              }}
            >
              <SelectField label="Kind" value={kind} onChange={(e) => setKind(e.target.value as "update" | "proof")} options={[{ value: "update", label: "Progress update" }, { value: "proof", label: "Proof of delivery" }]} />
              <TextArea label="Text (public)" value={body} onChange={(e) => setBody(e.target.value)} error={err.body} maxLength={5000} hint="Shown on the project page. For proof, say what was delivered, where and when, and where the photos or invoices are kept." />
              <SubmitButton busy={busy === "update"}>Post</SubmitButton>
            </form>
            {p.updates.length ? (
              <ul className="rows">
                {p.updates.map((u, i) => (
                  <li key={i}>
                    <span className="row-main">
                      <strong>{u.kind === "proof" ? "Proof of delivery" : "Update"}</strong>
                      <span className="small muted">{watTime(u.created_at)}</span>
                      <span className="small" style={{ whiteSpace: "pre-line" }}>{u.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">No updates yet.</p>
            )}
          </Panel>
        </div>
      </Grid>
    </>
  );
}

type UserRow = { id: number; name: string; email: string; state: string | null; assignments: { id: number; role: string; role_label: string; status: string; scope: string | null }[] };
// Roles the API can grant (the website's extra "shopper" view is not a server role).
const GRANTABLE = allRoles.filter((r) => r.key !== "member" && r.key !== "shopper").map((r) => ({ value: r.key, label: r.label }));
const SCOPE: Record<string, "state" | "lga" | "country" | null> = { "street-leader": "lga", "ward-leader": "lga", "state-coordinator": "state", "country-coordinator": "country", safeguarding: "state" };

/* NC-10 */
function UsersAndRoles() {
  return (
    <>
      <RoleApplicationsQueue intro="Every application for a role above Member. State coordinators also decide street and ward leader applications in their state." />
      <UserAdmin />
    </>
  );
}

function UserAdmin() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [error, setError] = useState("");
  const [grantFor, setGrantFor] = useState<UserRow | null>(null);
  const [g, setG] = useState({ role: "", state: "", lga: "", label: "", reason: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const { status: lgaStatus, options: lgaOptions } = useLgas(g.state);
  const search = async (term = q) => {
    if (term.trim().length < 3) return setError("Type at least 3 letters of a name or email address.");
    setError("");
    try {
      setUsers((await api<{ users: UserRow[] }>(`/admin/users?q=${encodeURIComponent(term.trim())}`)).users);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const scope = SCOPE[g.role] ?? null;
  return (
    <Grid>
      <Panel title="Find a member">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <TextField label="Name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit" className="btn btn-outline">
            Search
          </button>
        </form>
        {error && <p className="field-error">{error}</p>}
        {users && !users.length && <EmptyState title="Nobody found" text="Check the spelling, or search by email address." />}
        {!!users?.length && (
          <ul className="rows">
            {users.map((u) => (
              <li key={u.id}>
                <span className="row-main">
                  <strong>{u.name}</strong>
                  <span className="small muted">
                    {u.email}
                    {u.state ? ` · ${u.state}` : ""}
                  </span>
                  {u.assignments.map((a) => (
                    <span key={a.id} className="small">
                      {a.role_label}
                      {a.scope ? ` (${a.scope})` : ""} · <Badge tone={a.status === "active" ? "ok" : a.status === "suspended" ? "danger" : "muted"}>{a.status}</Badge>
                      {a.role !== "member" &&
                        (["active", "suspended", "ended"] as const)
                          .filter((s) => s !== a.status)
                          .map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="linklike small"
                              style={{ marginLeft: 8 }}
                              disabled={!!busy}
                              onClick={async () => {
                                const reason = window.prompt(`Reason for ${s === "active" ? "reinstating" : s === "suspended" ? "suspending" : "ending"} this role (recorded):`);
                                if (!reason?.trim()) return;
                                setBusy(`a${a.id}`);
                                try {
                                  const r = await api<{ message: string }>(`/admin/role-assignments/${a.id}/status`, { method: "POST", body: { status: s, reason: reason.trim() } });
                                  toast(r.message);
                                  void search();
                                } catch (e) {
                                  toast(errorMessage(e));
                                } finally {
                                  setBusy("");
                                }
                              }}
                            >
                              {s === "active" ? "Reinstate" : s === "suspended" ? "Suspend" : "End"}
                            </button>
                          ))}
                    </span>
                  ))}
                </span>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setGrantFor(u); setG({ role: "", state: "", lga: "", label: "", reason: "" }); setErr({}); }}>
                  Grant a role
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">Searches are recorded in the audit log. Nobody can change their own roles.</p>
      </Panel>
      <Panel title={grantFor ? `Grant a role to ${grantFor.name}` : "Grant a role"}>
        {!grantFor ? (
          <p className="muted">Find the member first, then choose “Grant a role”. The person must already have a member account.</p>
        ) : (
          <form
            className="form-grid"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const x: Record<string, string> = {};
              if (!g.role) x.role = "Choose the role.";
              if (g.role === "state-coordinator" && !g.state) x.state = "Choose the state.";
              if (g.reason.trim().length < 5) x.reason = "Give the reason (it is recorded).";
              setErr(x);
              if (Object.keys(x).length) return;
              setBusy("grant");
              try {
                const r = await api<{ message: string }>(`/admin/users/${grantFor.id}/roles`, { method: "POST", body: { role: g.role, state: g.state || undefined, lga: g.lga || undefined, scope_label: g.label.trim() || undefined, reason: g.reason.trim() } });
                toast(r.message);
                setGrantFor(null);
                void search();
              } catch (er) {
                setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
              } finally {
                setBusy("");
              }
            }}
          >
            {err.form && <Notice tone="danger" title="Not granted">{err.form}</Notice>}
            <SelectField label="Role" value={g.role} onChange={(e) => setG({ ...g, role: e.target.value })} options={GRANTABLE} placeholder="Choose" error={err.role} required />
            {(scope === "state" || scope === "lga") && (
              <SelectField label={g.role === "safeguarding" ? "State (leave empty for the National Lead)" : "State"} value={g.state} onChange={(e) => setG({ ...g, state: e.target.value, lga: "" })} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder={g.role === "safeguarding" ? "Nationwide" : "Choose"} error={err.state} />
            )}
            {scope === "lga" && (
              <SelectField label="LGA" value={g.lga} onChange={(e) => setG({ ...g, lga: e.target.value })} options={lgaOptions} placeholder={!g.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Choose"} disabled={!g.state || lgaStatus === "loading"} error={err.lga} />
            )}
            {(scope === "lga" || scope === "country") && (
              <TextField label={scope === "country" ? "Country" : "Ward and street"} value={g.label} onChange={(e) => setG({ ...g, label: e.target.value })} error={err.scope_label} maxLength={120} />
            )}
            <TextArea label="Reason (recorded)" value={g.reason} onChange={(e) => setG({ ...g, reason: e.target.value })} error={err.reason} maxLength={500} required />
            <p className="small muted">Granting a role signs the person out, so their next sign-in needs the emailed code.</p>
            <div className="form-actions">
              <SubmitButton busy={busy === "grant"}>Grant role</SubmitButton>
              <button type="button" className="btn btn-ghost" onClick={() => setGrantFor(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </Panel>
    </Grid>
  );
}
