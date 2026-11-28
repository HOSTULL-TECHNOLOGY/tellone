"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, ShieldAlert } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/Shell";
import { Badge, Grid, Kpis, Panel, type Tone } from "@/components/dashboard/kit";
import { DataTable } from "@/components/ui/DataTable";
import { SelectField, SubmitButton, TextArea, TextField, isEmail } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError, errorMessage } from "@/lib/api";
import { download } from "./common";

/**
 * Safeguarding Lead and state focal points (SG-1 to SG-5), on the TBH One API (/safeguarding/*). The server decides
 * what each person may see: the National Lead sees every case; a focal point sees only cases in their state(s) and
 * never sexual-abuse or child-safety cases. Every case opened is recorded in the access log.
 */

type Row = {
  reference: string;
  category: string;
  category_label: string | null;
  severity: "critical" | "high" | "low";
  status: Status;
  state: string | null;
  created_at: string;
  due_at: string | null;
  first_response_at: string | null;
  overdue: boolean;
  lead_only: boolean;
  assigned_to: string | null;
};
type Full = Row & {
  description: string;
  lga: string | null;
  occurred_on: string | null;
  people_involved: string | null;
  anonymous: boolean;
  outcome: string | null;
  reporter: { name: string | null; email: string | null; phone: string | null; contact_ok: boolean } | null;
  actions: { type: string; body: string | null; by: string | null; at: string }[];
};
type Status = "new" | "triaged" | "investigating" | "escalated" | "resolved" | "closed";
type Metrics = {
  days: number;
  total: number;
  by_severity: Record<string, number>;
  by_category: Record<string, number>;
  by_status: Record<string, number>;
  median_first_response_minutes: number | null;
  open: number;
  open_overdue: number;
};

const STATUSES: { value: Status; label: string }[] = [
  { value: "new", label: "New" },
  { value: "triaged", label: "Triaged" },
  { value: "investigating", label: "Investigating" },
  { value: "escalated", label: "Escalated" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];
const statusLabel = (s: string) => STATUSES.find((x) => x.value === s)?.label ?? s;
const SEVERITY: Record<Row["severity"], { label: string; tone: Tone }> = {
  critical: { label: "Critical", tone: "danger" },
  high: { label: "High", tone: "warn" },
  low: { label: "Low", tone: "muted" },
};
const ACTION_LABEL: Record<string, string> = { note: "Note", status: "Status change", assign_to_me: "Assigned", escalate: "Escalated" };

/** The API returns database times in UTC without a zone ("2026-11-28 10:00:00"). */
const utc = (s: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s.replace(" ", "T")}Z`);
const when = (s: string | null) => (s ? utc(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "–");
function dueText(r: Row): { text: string; tone: Tone } {
  if (["resolved", "closed"].includes(r.status)) return { text: "Closed", tone: "muted" };
  if (r.first_response_at) return { text: `Answered ${when(r.first_response_at)}`, tone: "ok" };
  if (!r.due_at) return { text: "–", tone: "muted" };
  const mins = Math.round((utc(r.due_at).getTime() - Date.now()) / 60_000);
  const span = (m: number) => (Math.abs(m) >= 120 ? `${Math.round(Math.abs(m) / 60)} h` : `${Math.abs(m)} min`);
  return mins < 0 ? { text: `Overdue by ${span(mins)}`, tone: "danger" } : { text: `Respond within ${span(mins)}`, tone: mins <= 30 ? "warn" : "info" };
}
const caseHref = (ref: string) => `/dashboard/safeguarding/cases?ref=${encodeURIComponent(ref)}`;

export default function SafeguardingDashboard({ section }: { section: string }) {
  return (
    <DashboardShell role="safeguarding" section={section}>
      {() => {
        switch (section) {
          case "cases":
            return <Cases />;
          case "contacts":
            return <Contacts />;
          case "suspensions":
            return <Suspensions />;
          case "report":
            return <WeeklyReport />;
          default:
            return <Queue />;
        }
      }}
    </DashboardShell>
  );
}

function useIncidents(status: string, severity: string) {
  const [data, setData] = useState<{ incidents: Row[]; is_lead: boolean } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    const q = new URLSearchParams(Object.entries({ status, severity }).filter(([, v]) => v) as [string, string][]).toString();
    api<{ incidents: Row[]; is_lead: boolean }>(`/safeguarding/incidents${q ? `?${q}` : ""}`)
      .then((r) => {
        setData(r);
        setError("");
      })
      .catch((e) => setError(errorMessage(e)));
  }, [status, severity]);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000); // the queue refreshes every minute
    return () => window.clearInterval(t);
  }, [load]);
  return { data, error };
}

function IncidentTable({ rows, caption }: { rows: Row[]; caption: string }) {
  return (
    <DataTable
      rows={rows}
      rowKey={(r) => r.reference}
      caption={caption}
      pageSize={25}
      columns={[
        { key: "reference", header: "Case", render: (r) => <a href={caseHref(r.reference)} style={{ whiteSpace: "nowrap" }}>{r.reference}</a>, sortable: true },
        { key: "severity", header: "Severity", render: (r) => <Badge tone={SEVERITY[r.severity].tone}>{SEVERITY[r.severity].label}</Badge>, value: (r) => ({ critical: 0, high: 1, low: 2 })[r.severity], sortable: true },
        { key: "category", header: "Concern", render: (r) => r.category_label ?? r.category, sortable: true },
        { key: "status", header: "Status", render: (r) => statusLabel(r.status), sortable: true },
        { key: "state", header: "State", render: (r) => r.state ?? "–", sortable: true },
        { key: "due", header: "Response", render: (r) => { const d = dueText(r); return <Badge tone={d.tone}>{d.text}</Badge>; }, value: (r) => (r.due_at ? utc(r.due_at).getTime() : 0), sortable: true },
        { key: "assigned_to", header: "Assigned", render: (r) => r.assigned_to ?? "–" },
        { key: "created_at", header: "Reported", render: (r) => when(r.created_at), value: (r) => utc(r.created_at).getTime(), sortable: true },
      ]}
    />
  );
}

/* SG-1: open cases first, by severity and due time */
function Queue() {
  const [status, setStatus] = useState("open");
  const [severity, setSeverity] = useState("");
  const { data, error } = useIncidents(status, severity);
  const [m, setM] = useState<Metrics | null>(null);
  useEffect(() => {
    api<Metrics>("/safeguarding/metrics?days=7").then(setM).catch(() => undefined);
  }, []);
  return (
    <>
      <Kpis
        items={[
          { label: "Open cases", value: m ? m.open : "…" },
          { label: "Past response time", value: m ? m.open_overdue : "…", tone: m && m.open_overdue > 0 ? "danger" : undefined },
          { label: "Reports in 7 days", value: m ? m.total : "…" },
          { label: "Median first response", value: m ? (m.median_first_response_minutes === null ? "–" : `${m.median_first_response_minutes} min`) : "…" },
        ]}
      />
      <Panel title="Incident queue">
        <p className="small muted">
          Response times: critical within 1 hour, high within 24 hours, low within 72 hours. {data && !data.is_lead && "As a state focal point you see cases in your state(s); sexual-abuse and child-safety cases go to the National Lead only."}
        </p>
        <div className="filters">
          <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: "open", label: "All open cases" }, ...STATUSES]} placeholder="All cases" />
          <SelectField label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)} options={Object.entries(SEVERITY).map(([value, s]) => ({ value, label: s.label }))} placeholder="All severities" />
        </div>
        {error && <Notice tone="danger" title="The queue could not be loaded">{error}</Notice>}
        {!data && !error && <p className="small muted" aria-busy="true">Loading cases…</p>}
        {data && !data.incidents.length && <EmptyState title={status === "open" ? "No open cases" : "No cases match"} text="New reports appear here within a minute." />}
        {!!data?.incidents.length && <IncidentTable rows={data.incidents} caption="Safeguarding cases" />}
      </Panel>
    </>
  );
}

/* SG-2: one case (?ref=), or every case with a reference search */
function Cases() {
  const [ref, setRef] = useState<string | null | undefined>(undefined);
  useEffect(() => setRef(new URLSearchParams(window.location.search).get("ref")), []);
  if (ref === undefined) return null;
  return ref ? <CaseRecord reference={ref} /> : <AllCases />;
}

function AllCases() {
  const { data, error } = useIncidents("", "");
  const [find, setFind] = useState("");
  return (
    <Panel title="Case records">
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          const r = find.trim().toUpperCase();
          if (r) window.location.href = caseHref(r);
        }}
      >
        <TextField label="Open a case by reference" placeholder="SG-XXXXXX" value={find} onChange={(e) => setFind(e.target.value)} />
        <button type="submit" className="btn btn-outline">
          Open
        </button>
      </form>
      {error && <Notice tone="danger" title="Cases could not be loaded">{error}</Notice>}
      {!data && !error && <p className="small muted" aria-busy="true">Loading cases…</p>}
      {data && !data.incidents.length && <EmptyState title="No cases yet" text="Reports made on the Report a concern page appear here." />}
      {!!data?.incidents.length && <IncidentTable rows={data.incidents} caption="All safeguarding cases you can see" />}
    </Panel>
  );
}

function CaseRecord({ reference }: { reference: string }) {
  const toast = useToast();
  const [c, setC] = useState<Full | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [outcome, setOutcome] = useState("");
  const [escalation, setEscalation] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});

  useEffect(() => {
    api<{ incident: Full }>(`/safeguarding/incidents/${encodeURIComponent(reference)}`)
      .then((r) => setC(r.incident))
      .catch((e) => (e instanceof ApiError && e.status === 404 ? setMissing(true) : setError(errorMessage(e))));
  }, [reference]);

  const act = async (type: "note" | "status" | "assign_to_me" | "escalate", body: Record<string, string>, done: string) => {
    setBusy(type);
    setErr({});
    try {
      const r = await api<{ incident: Full }>(`/safeguarding/incidents/${encodeURIComponent(reference)}/actions`, { method: "POST", body: { type, ...body } });
      setC(r.incident);
      toast(done);
      return true;
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 422 ? e.fieldErrors() : { form: errorMessage(e) });
      return false;
    } finally {
      setBusy("");
    }
  };

  if (missing)
    return (
      <Panel title={reference}>
        <EmptyState title="Case not found" text="It does not exist, or it is outside the cases you are allowed to see." action={<a className="btn btn-outline" href="/dashboard/safeguarding/cases">All cases</a>} />
      </Panel>
    );
  if (error) return <Notice tone="danger" title="This case could not be loaded">{error}</Notice>;
  if (!c) return <p className="small muted" aria-busy="true">Loading case…</p>;
  const due = dueText(c);
  const open = !["resolved", "closed"].includes(c.status);

  return (
    <>
      <p className="small">
        <a href="/dashboard/safeguarding/cases">← All cases</a>
      </p>
      <Panel title={`Case ${c.reference}`} action={<Badge tone={SEVERITY[c.severity].tone}>{SEVERITY[c.severity].label}</Badge>}>
        <dl className="kv">
          <dt>Concern</dt>
          <dd>{c.category_label ?? c.category}{c.lead_only ? " · National Lead only" : ""}</dd>
          <dt>Status</dt>
          <dd>{statusLabel(c.status)}</dd>
          <dt>Response</dt>
          <dd><Badge tone={due.tone}>{due.text}</Badge></dd>
          <dt>Assigned to</dt>
          <dd>{c.assigned_to ?? "Nobody yet"}</dd>
          <dt>Where</dt>
          <dd>{[c.lga, c.state].filter(Boolean).join(", ") || "Not given"}</dd>
          <dt>When it happened</dt>
          <dd>{c.occurred_on ?? "Not given"}</dd>
          <dt>Reported</dt>
          <dd>{when(c.created_at)}</dd>
        </dl>
        <h3>What happened</h3>
        <p style={{ whiteSpace: "pre-line" }}>{c.description}</p>
        {c.people_involved && (
          <>
            <h3>People involved</h3>
            <p style={{ whiteSpace: "pre-line" }}>{c.people_involved}</p>
          </>
        )}
        <h3>Reporter</h3>
        {c.anonymous || !c.reporter ? (
          <p className="muted">Anonymous report: no contact details were collected.</p>
        ) : (
          <p>
            {c.reporter.name ?? "Name not given"}
            {c.reporter.email && <> · <a href={`mailto:${c.reporter.email}`}>{c.reporter.email}</a></>}
            {c.reporter.phone && <> · <a href={`tel:${c.reporter.phone}`}>{c.reporter.phone}</a></>}
            <br />
            <span className="small muted">{c.reporter.contact_ok ? "Agreed to be contacted." : "Asked not to be contacted."}</span>
          </p>
        )}
        {c.outcome && (
          <>
            <h3>Outcome</h3>
            <p style={{ whiteSpace: "pre-line" }}>{c.outcome}</p>
          </>
        )}
      </Panel>

      {err.form && <Notice tone="danger" title="That action was not saved">{err.form}</Notice>}
      <Grid>
        <Panel title="Act on this case">
          {!c.assigned_to && (
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void act("assign_to_me", {}, "Assigned to you")}>
              Assign to me
            </button>
          )}
          <form
            className="form-grid"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (!note.trim()) return setErr({ body: "Write the note first." });
              if (await act("note", { body: note.trim() }, "Note added")) setNote("");
            }}
          >
            <TextArea label="Add a note" value={note} onChange={(e) => setNote(e.target.value)} error={err.body} maxLength={5000} hint="Notes are part of the case record. Write facts, not opinions." />
            <SubmitButton busy={busy === "note"}>Add note</SubmitButton>
          </form>
          <form
            className="form-grid"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (!status) return setErr({ status: "Choose the new status." });
              const closing = status === "resolved" || status === "closed";
              if (closing && !outcome.trim() && !c.outcome) return setErr({ outcome: "Record the outcome before resolving or closing." });
              if (await act("status", { status, ...(outcome.trim() ? { outcome: outcome.trim() } : {}) }, `Status: ${statusLabel(status)}`)) {
                setStatus("");
                setOutcome("");
              }
            }}
          >
            <SelectField label="Change status" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUSES.filter((s) => s.value !== c.status)} placeholder="Choose" error={err.status} />
            {(status === "resolved" || status === "closed") && (
              <TextArea label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} error={err.outcome} maxLength={5000} required={!c.outcome} hint="What was done, and what the reporter was told." />
            )}
            <SubmitButton busy={busy === "status"}>Save status</SubmitButton>
          </form>
          {open && c.status !== "escalated" && (
            <form
              className="form-grid"
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (!escalation.trim()) return setErr({ escalation: "Say why you are escalating." });
                if (await act("escalate", { body: escalation.trim() }, "Escalated to the National Safeguarding Lead")) setEscalation("");
              }}
            >
              <TextArea label="Escalate to the National Lead" value={escalation} onChange={(e) => setEscalation(e.target.value)} error={err.escalation} maxLength={5000} />
              <SubmitButton busy={busy === "escalate"} className="btn btn-danger">
                <ShieldAlert size={16} aria-hidden /> Escalate
              </SubmitButton>
            </form>
          )}
        </Panel>
        <Panel title="Case history">
          {c.actions.length ? (
            <ul className="rows">
              {c.actions.map((a, i) => (
                <li key={i}>
                  <span className="row-main">
                    <strong>{ACTION_LABEL[a.type] ?? a.type}</strong>
                    <span className="small muted">
                      {when(a.at)}
                      {a.by ? ` · ${a.by}` : ""}
                    </span>
                    {a.body && <span className="small" style={{ whiteSpace: "pre-line" }}>{a.body}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No actions yet" text="The first action you take counts as the first response." />
          )}
        </Panel>
      </Grid>
    </>
  );
}

type Contact = { id: number; kind: "police" | "medical" | "legal" | "other"; name: string; phone: string | null; email: string | null; area: string | null; notes: string | null };
const KINDS = [
  { value: "police", label: "Police" },
  { value: "medical", label: "Medical" },
  { value: "legal", label: "Legal" },
  { value: "other", label: "Other" },
];

/* SG-3 */
function Contacts() {
  const toast = useToast();
  const [rows, setRows] = useState<Contact[] | null>(null);
  const [error, setError] = useState("");
  const [isLead, setIsLead] = useState(false);
  const [f, setF] = useState({ kind: "", name: "", phone: "", email: "", area: "", notes: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ contacts: Contact[] }>("/safeguarding/contacts")
      .then((r) => setRows(r.contacts))
      .catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    void load();
    // Only the National Lead edits contacts: the incident list tells us which one this person is.
    api<{ is_lead: boolean }>("/safeguarding/incidents?status=closed").then((r) => setIsLead(r.is_lead)).catch(() => undefined);
  }, []);
  return (
    <Grid>
      <Panel title="Escalation contacts">
        {error && <Notice tone="danger" title="Contacts could not be loaded">{error}</Notice>}
        {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
        {rows && !rows.length && <EmptyState title="No contacts yet" text={isLead ? "Add police, medical and legal contacts for each area." : "The National Lead adds police, medical and legal contacts."} />}
        {!!rows?.length && (
          <ul className="rows">
            {rows.map((c) => (
              <li key={c.id}>
                <span className="row-main">
                  <strong>{c.name}</strong>
                  <span className="small muted">
                    {KINDS.find((k) => k.value === c.kind)?.label}
                    {c.area ? ` · ${c.area}` : ""}
                  </span>
                  <span className="small">
                    {c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}
                    {c.phone && c.email && " · "}
                    {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
                  </span>
                  {c.notes && <span className="small muted">{c.notes}</span>}
                </span>
                {isLead && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={async () => {
                      try {
                        await api(`/safeguarding/contacts/${c.id}`, { method: "DELETE" });
                        toast("Contact removed");
                        void load();
                      } catch (e) {
                        toast(errorMessage(e));
                      }
                    }}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {isLead && (
        <Panel title="Add a contact">
          <form
            className="form-grid"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const x: Record<string, string> = {};
              if (!f.kind) x.kind = "Choose the kind of contact.";
              if (!f.name.trim()) x.name = "Enter the name.";
              if (f.email && !isEmail(f.email)) x.email = "Enter a valid email address.";
              if (!f.phone.trim() && !f.email.trim()) x.phone = "Give a phone number or an email address.";
              setErr(x);
              if (Object.keys(x).length) return;
              setBusy(true);
              try {
                await api("/safeguarding/contacts", { method: "POST", body: { kind: f.kind, name: f.name.trim(), phone: f.phone.trim() || null, email: f.email.trim() || null, area: f.area.trim() || null, notes: f.notes.trim() || null } });
                setF({ kind: "", name: "", phone: "", email: "", area: "", notes: "" });
                toast("Contact added");
                void load();
              } catch (er) {
                setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
              } finally {
                setBusy(false);
              }
            }}
          >
            {err.form && <Notice tone="danger" title="Not saved">{err.form}</Notice>}
            <SelectField label="Kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} options={KINDS} placeholder="Choose" error={err.kind} required />
            <TextField label="Name or service" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={err.name} required maxLength={120} />
            <TextField label="Phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={err.phone} maxLength={40} />
            <TextField label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={err.email} />
            <TextField label="Area covered" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} error={err.area} maxLength={120} hint="A state, an LGA or 'Nationwide'." />
            <TextField label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} error={err.notes} maxLength={500} />
            <SubmitButton busy={busy}>Add contact</SubmitButton>
          </form>
        </Panel>
      )}
    </Grid>
  );
}

/* SG-4 */
function Suspensions() {
  const toast = useToast();
  const [rows, setRows] = useState<{ user: string; role: string; reason: string; since: string }[] | null>(null);
  const [error, setError] = useState("");
  const [f, setF] = useState({ email: "", reason: "", reference: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ suspensions: { user: string; role: string; reason: string; since: string }[] }>("/safeguarding/suspensions")
      .then((r) => setRows(r.suspensions))
      .catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);
  return (
    <Grid>
      <Panel title="Suspend a person's roles">
        <p className="small">
          Pauses every role above Member and signs the person out everywhere. Their membership stays. The National team can reinstate roles. State focal points can suspend members of their own state, but not staff: escalate those to the National Lead.
        </p>
        <form
          className="form-grid"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const x: Record<string, string> = {};
            if (!isEmail(f.email)) x.email = "Enter the member's email address.";
            if (f.reason.trim().length < 10) x.reason = "Give the reason (at least 10 characters).";
            setErr(x);
            if (Object.keys(x).length) return;
            setBusy(true);
            try {
              const r = await api<{ message: string }>("/safeguarding/suspensions", { method: "POST", body: { email: f.email.trim(), reason: f.reason.trim(), reference: f.reference.trim() || undefined } });
              toast(r.message);
              setF({ email: "", reason: "", reference: "" });
              void load();
            } catch (er) {
              setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
            } finally {
              setBusy(false);
            }
          }}
        >
          {err.form && <Notice tone="danger" title="Not suspended">{err.form}</Notice>}
          <TextField label="Member's email address" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={err.email} required />
          <TextArea label="Reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} error={err.reason} required maxLength={1000} hint="Recorded with the suspension. Keep it factual." />
          <TextField label="Case reference (optional)" placeholder="SG-XXXXXX" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} error={err.reference} maxLength={12} />
          <SubmitButton busy={busy} className="btn btn-danger">
            Suspend roles
          </SubmitButton>
        </form>
      </Panel>
      <Panel title="Current safeguarding suspensions">
        {error && <Notice tone="danger" title="Suspensions could not be loaded">{error}</Notice>}
        {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
        {rows && !rows.length && <EmptyState title="No suspensions" text="Roles suspended for safeguarding reasons appear here." />}
        {!!rows?.length && (
          <ul className="rows">
            {rows.map((r, i) => (
              <li key={i}>
                <span className="row-main">
                  <strong>{r.user}</strong>
                  <span className="small muted">
                    {r.role} · since {when(r.since)}
                  </span>
                  <span className="small">{r.reason.replace(/^Safeguarding:\s*/, "")}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Grid>
  );
}

/* SG-5: counts only, never names or descriptions */
function WeeklyReport() {
  const [days, setDays] = useState("7");
  const [m, setM] = useState<Metrics | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setM(null);
    api<Metrics>(`/safeguarding/metrics?days=${days}`)
      .then(setM)
      .catch((e) => setError(errorMessage(e)));
  }, [days]);
  const table = (title: string, data: Record<string, number>, label: (k: string) => string = (k) => k) => (
    <Panel title={title}>
      {Object.keys(data).length ? (
        <table className="ctable">
          <tbody>
            {Object.entries(data).map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{label(k)}</th>
                <td className="num">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">None in this period.</p>
      )}
    </Panel>
  );
  return (
    <>
      <div className="filters">
        <SelectField label="Period" value={days} onChange={(e) => setDays(e.target.value)} options={[{ value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }]} />
        {m && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              const lines = [["Measure", "Value"], ["Period (days)", String(m.days)], ["Reports", String(m.total)], ["Open now", String(m.open)], ["Open past response time", String(m.open_overdue)], ["Median first response (minutes)", m.median_first_response_minutes === null ? "" : String(m.median_first_response_minutes)]];
              for (const [k, v] of Object.entries(m.by_severity)) lines.push([`Severity: ${SEVERITY[k as Row["severity"]]?.label ?? k}`, String(v)]);
              for (const [k, v] of Object.entries(m.by_category)) lines.push([`Concern: ${k}`, String(v)]);
              for (const [k, v] of Object.entries(m.by_status)) lines.push([`Status: ${statusLabel(k)}`, String(v)]);
              download(`tbh-one-safeguarding-${m.days}-days.csv`, lines.map((l) => l.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n", "text/csv");
            }}
          >
            <Download size={16} aria-hidden /> Download CSV
          </button>
        )}
      </div>
      {error && <Notice tone="danger" title="The report could not be loaded">{error}</Notice>}
      {!m && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {m && (
        <>
          <Kpis
            items={[
              { label: "Reports", value: m.total },
              { label: "Open now", value: m.open },
              { label: "Open past response time", value: m.open_overdue, tone: m.open_overdue ? "danger" : undefined },
              { label: "Median first response", value: m.median_first_response_minutes === null ? "–" : `${m.median_first_response_minutes} min` },
            ]}
          />
          <Grid cols={3}>
            {table("By severity", m.by_severity, (k) => SEVERITY[k as Row["severity"]]?.label ?? k)}
            {table("By concern", m.by_category)}
            {table("By status", m.by_status, statusLabel)}
          </Grid>
          <p className="small muted">Counts only. Names and descriptions are never included in reports.</p>
        </>
      )}
    </>
  );
}
