"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/Shell";
import { Badge, Grid, Kpis, Panel, type Tone } from "@/components/dashboard/kit";
import { DataTable } from "@/components/ui/DataTable";
import { Dialog } from "@/components/ui/Interactive";
import { SelectField, SubmitButton, TextArea, TextField, isEmail } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError, errorMessage } from "@/lib/api";
import { roles as allRoles } from "@/data/roles";
import { csv, download, naira, watTime } from "./common";
import { SectionComingSoon } from "./pending";
import { PayoutQueue } from "./finance-payouts";

/**
 * Finance (FN-1, FN-4, FN-5) on the TBH One API. Every contribution has a named contributor (GR-4). Money from outside
 * Nigeria, and large amounts, are held; a held contribution is cleared or rejected by a different finance user from
 * the one who recorded it (two-person rule, enforced by the server).
 */
export default function FinanceDashboard({ section }: { section: string }) {
  return (
    <DashboardShell role="finance" section={section}>
      {() => {
        switch (section) {
          case "overview":
            return <Ledger />;
          case "holds":
            return <Holds />;
          case "reports":
            return <MonthlyReport />;
          case "payouts":
            return <PayoutQueue />;
          default:
            return <SectionComingSoon role="finance" title={allRoles.find((r) => r.key === "finance")?.sections.find((s) => s.slug === section)?.label ?? "Coming soon"} />;
        }
      }}
    </DashboardShell>
  );
}

type Contribution = {
  id: number;
  reference: string;
  project: string | null;
  project_id: number;
  contributor_name: string;
  contributor_email: string | null;
  contributor_phone: string | null;
  amount_naira: number;
  method: string;
  source_country: string;
  received_on: string;
  provider_ref: string | null;
  status: "received" | "held" | "cleared" | "rejected";
  hold_reason: string | null;
  notes: string | null;
  recorded_by: string | null;
  cleared_by: string | null;
  decision_note: string | null;
  created_at: string;
};
const C_STATUS: Record<Contribution["status"], { label: string; tone: Tone }> = {
  received: { label: "Received", tone: "ok" },
  held: { label: "Held", tone: "warn" },
  cleared: { label: "Cleared", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
};
const HOLD: Record<string, string> = { foreign_source: "Money from outside Nigeria", legal_review: "Legal review (₦5,000,000 or more)", id_source_check: "ID and source-of-funds check (₦1,000,000 or more)" };
const METHODS = [
  { value: "transfer", label: "Bank transfer" },
  { value: "card", label: "Card" },
  { value: "ussd", label: "USSD" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
];
const COUNTRIES = [
  { value: "NG", label: "Nigeria" },
  { value: "GB", label: "United Kingdom" },
  { value: "US", label: "United States" },
  { value: "CA", label: "Canada" },
  { value: "IE", label: "Ireland" },
  { value: "DE", label: "Germany" },
  { value: "ZA", label: "South Africa" },
  { value: "GH", label: "Ghana" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "XX", label: "Another country" },
];

function useContributions(status: string) {
  const [rows, setRows] = useState<Contribution[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<{ contributions: Contribution[] }>(`/finance/contributions${status ? `?status=${status}` : ""}`)
      .then((r) => {
        setRows(r.contributions);
        setError("");
      })
      .catch((e) => setError(errorMessage(e)));
  }, [status]);
  useEffect(load, [load]);
  return { rows, error, load };
}

function ContributionTable({ rows, action }: { rows: Contribution[]; action?: (c: Contribution) => React.ReactNode }) {
  return (
    <DataTable
      rows={rows}
      rowKey={(c) => String(c.id)}
      caption="Contributions"
      pageSize={25}
      columns={[
        { key: "reference", header: "Reference", render: (c) => <span style={{ whiteSpace: "nowrap" }}>{c.reference}</span>, sortable: true },
        { key: "received_on", header: "Received", sortable: true },
        { key: "contributor_name", header: "Contributor", render: (c) => <>{c.contributor_name}<br /><span className="small muted">{c.contributor_email ?? c.contributor_phone}</span></>, sortable: true },
        { key: "project", header: "Project", render: (c) => c.project ?? "–", sortable: true },
        { key: "amount_naira", header: "Amount", render: (c) => naira(c.amount_naira), value: (c) => c.amount_naira, align: "right", sortable: true },
        { key: "source_country", header: "From", sortable: true },
        { key: "status", header: "Status", render: (c) => <><Badge tone={C_STATUS[c.status].tone}>{C_STATUS[c.status].label}</Badge>{c.hold_reason && <><br /><span className="small muted">{HOLD[c.hold_reason] ?? c.hold_reason}</span></>}</>, sortable: true },
        { key: "recorded_by", header: "Recorded / decided by", render: (c) => `${c.recorded_by ?? "–"}${c.cleared_by ? ` / ${c.cleared_by}` : ""}` },
        ...(action ? [{ key: "act", header: "", render: action }] : []),
      ]}
    />
  );
}

/* FN-1 */
function Ledger() {
  const [status, setStatus] = useState("");
  const { rows, error, load } = useContributions(status);
  const counted = rows?.filter((c) => c.status === "received" || c.status === "cleared") ?? [];
  const held = rows?.filter((c) => c.status === "held") ?? [];
  return (
    <>
      <Kpis
        items={[
          { label: "Counted (received + cleared)", value: rows ? naira(counted.reduce((n, c) => n + c.amount_naira, 0)) : "…" },
          { label: "Held for checks", value: rows ? naira(held.reduce((n, c) => n + c.amount_naira, 0)) : "…", sub: rows ? `${held.length} contribution${held.length === 1 ? "" : "s"}` : undefined, tone: held.length ? "warn" : undefined },
          { label: "Contributions listed", value: rows ? rows.length : "…" },
        ]}
      />
      <Grid>
        <Panel title="Inflows ledger">
          <div className="filters">
            <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={Object.entries(C_STATUS).map(([value, s]) => ({ value, label: s.label }))} placeholder="All" />
          </div>
          {error && <Notice tone="danger" title="The ledger could not be loaded">{error}</Notice>}
          {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
          {rows && !rows.length && <EmptyState title="No contributions yet" text="Record each contribution as it arrives, with the contributor's full name." />}
          {!!rows?.length && <ContributionTable rows={rows} />}
        </Panel>
        <RecordContribution onSaved={load} />
      </Grid>
    </>
  );
}

function RecordContribution({ onSaved }: { onSaved: () => void }) {
  const toast = useToast();
  const [projects, setProjects] = useState<{ value: string; label: string }[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const blank = { project: "", name: "", email: "", phone: "", amount: "", method: "", country: "NG", received: today, ref: "", notes: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  useEffect(() => {
    // Contributions are recorded against published projects (the public list).
    api<{ projects: { id: number; title: string; status: string }[] }>("/projects", { token: null })
      .then((r) => setProjects(r.projects.map((p) => ({ value: String(p.id), label: p.title }))))
      .catch(() => undefined);
  }, []);
  const up = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <Panel title="Record a contribution">
      <form
        className="form-grid"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const x: Record<string, string> = {};
          if (!f.project) x.project_id = "Choose the project.";
          if (f.name.trim().length < 3) x.contributor_name = "Every contribution needs the contributor's full name.";
          if (!f.email.trim() && !f.phone.trim()) x.contributor_email = "Give the contributor's email or phone, so it can be traced.";
          if (f.email && !isEmail(f.email)) x.contributor_email = "Enter a valid email address.";
          if (!/^\d+$/.test(f.amount) || Number(f.amount) < 1) x.amount_naira = "Enter the amount in naira.";
          if (!f.method) x.method = "Choose how it was paid.";
          if (f.country === "XX") x.source_country = "Choose the country, or ask the contributor.";
          setErr(x);
          setResult("");
          if (Object.keys(x).length) return;
          setBusy(true);
          try {
            const r = await api<{ message: string; contribution: Contribution }>("/finance/contributions", {
              method: "POST",
              body: { project_id: Number(f.project), contributor_name: f.name.trim(), contributor_email: f.email.trim() || null, contributor_phone: f.phone.trim() || null, amount_naira: Number(f.amount), method: f.method, source_country: f.country, received_on: f.received, provider_ref: f.ref.trim() || null, notes: f.notes.trim() || null },
            });
            setResult(`${r.contribution.reference}: ${r.message}`);
            toast(r.contribution.status === "held" ? "Recorded and held for checks" : "Contribution recorded");
            setF(blank);
            onSaved();
          } catch (er) {
            setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {err.form && <Notice tone="danger" title="Not recorded">{err.form}</Notice>}
        {result && <Notice tone="ok" title="Recorded">{result}</Notice>}
        <SelectField label="Project" value={f.project} onChange={(e) => up("project", e.target.value)} options={projects} placeholder={projects.length ? "Choose" : "No published projects yet"} error={err.project_id} required />
        <TextField label="Contributor's full name" value={f.name} onChange={(e) => up("name", e.target.value)} error={err.contributor_name} required maxLength={150} />
        <div className="form-grid form-grid-2">
          <TextField label="Email" type="email" value={f.email} onChange={(e) => up("email", e.target.value)} error={err.contributor_email} />
          <TextField label="Phone" type="tel" value={f.phone} onChange={(e) => up("phone", e.target.value)} error={err.contributor_phone} />
          <TextField label="Amount (₦)" inputMode="numeric" value={f.amount} onChange={(e) => up("amount", e.target.value.replace(/\D/g, ""))} error={err.amount_naira} required />
          <SelectField label="Method" value={f.method} onChange={(e) => up("method", e.target.value)} options={METHODS} placeholder="Choose" error={err.method} required />
          <SelectField label="Money came from" value={f.country} onChange={(e) => up("country", e.target.value)} options={COUNTRIES} error={err.source_country} hint="Money from outside Nigeria is held until it is cleared." />
          <TextField label="Received on" type="date" max={today} value={f.received} onChange={(e) => up("received", e.target.value)} error={err.received_on} required />
        </div>
        <TextField label="Bank or payment reference (optional)" value={f.ref} onChange={(e) => up("ref", e.target.value)} error={err.provider_ref} maxLength={80} hint="Each reference can be recorded only once." />
        <TextArea label="Notes (optional)" value={f.notes} onChange={(e) => up("notes", e.target.value)} error={err.notes} maxLength={1000} />
        <SubmitButton busy={busy}>Record contribution</SubmitButton>
        <p className="small muted">From ₦1,000,000 in one payment or one month from the same person, ID and source-of-funds checks apply; from ₦5,000,000, legal review. The ledger holds those automatically.</p>
      </form>
    </Panel>
  );
}

/* FN-4 */
function Holds() {
  const toast = useToast();
  const { rows, error, load } = useContributions("held");
  const [open, setOpen] = useState<Contribution | null>(null);
  const [decision, setDecision] = useState<"clear" | "reject">("clear");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Panel title="Holds & clearance">
      <p className="small">Held money does not count until it is cleared. The person who recorded a contribution cannot clear or reject it: another finance user must decide.</p>
      {error && <Notice tone="danger" title="Holds could not be loaded">{error}</Notice>}
      {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {rows && !rows.length && <EmptyState title="Nothing is held" text="Contributions from outside Nigeria and large amounts are held here for checks." />}
      {!!rows?.length && (
        <ContributionTable
          rows={rows}
          action={(c) => (
            <button type="button" className="btn btn-sm btn-outline" onClick={() => { setOpen(c); setDecision("clear"); setNote(""); setErr(""); }}>
              Decide
            </button>
          )}
        />
      )}
      <Dialog
        open={!!open}
        onClose={() => !busy && setOpen(null)}
        title={open ? `${open.reference}: ${naira(open.amount_naira)} from ${open.contributor_name}` : ""}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(null)} disabled={busy}>
              Cancel
            </button>
            <button type="submit" form="decide-hold" className={decision === "reject" ? "btn btn-danger" : "btn btn-primary"} disabled={busy} aria-busy={busy}>
              {decision === "clear" ? "Clear" : "Reject"}
            </button>
          </>
        }
      >
        {open && (
          <form
            id="decide-hold"
            className="form-grid"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (note.trim().length < 5) return setErr("Record what you checked (at least 5 characters).");
              setBusy(true);
              try {
                await api(`/finance/contributions/${open.id}/decide`, { method: "POST", body: { decision, note: note.trim() } });
                toast(decision === "clear" ? "Cleared: it now counts" : "Rejected");
                setOpen(null);
                load();
              } catch (er) {
                setErr(er instanceof ApiError ? (er.fieldErrors().decision ?? er.fieldErrors().note ?? er.message) : errorMessage(er));
              } finally {
                setBusy(false);
              }
            }}
          >
            <dl className="kv">
              <dt>Why it is held</dt>
              <dd>{open.hold_reason ? HOLD[open.hold_reason] ?? open.hold_reason : "–"}</dd>
              <dt>Project</dt>
              <dd>{open.project ?? "–"}</dd>
              <dt>Contact</dt>
              <dd>{[open.contributor_email, open.contributor_phone].filter(Boolean).join(" · ") || "–"}</dd>
              <dt>Method</dt>
              <dd>{METHODS.find((m) => m.value === open.method)?.label ?? open.method}{open.provider_ref ? ` · ref ${open.provider_ref}` : ""}</dd>
              <dt>Recorded by</dt>
              <dd>{open.recorded_by ?? "–"} on {watTime(open.created_at)}</dd>
            </dl>
            {open.notes && <p className="small">Notes: {open.notes}</p>}
            <SelectField label="Decision" value={decision} onChange={(e) => setDecision(e.target.value as "clear" | "reject")} options={[{ value: "clear", label: "Clear (checks passed)" }, { value: "reject", label: "Reject (return the money)" }]} />
            <TextArea label="What you checked (recorded)" value={note} onChange={(e) => setNote(e.target.value)} error={err} maxLength={1000} required />
          </form>
        )}
      </Dialog>
    </Panel>
  );
}

type Report = { month: string; income_naira: number; held_naira: number; rejected_naira: number; spend_naira?: number; by_category: { category: string; income_naira: number; spend_naira?: number }[]; by_project: { project: string; income_naira: number; contributions: number }[] };
const monthsSince = (first = "2026-11") => {
  const out: string[] = [];
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" }));
  for (let y = now.getFullYear(), m = now.getMonth() + 1; ; ) {
    const k = `${y}-${String(m).padStart(2, "0")}`;
    out.push(k);
    if (k <= first) break;
    if (--m === 0) { m = 12; y--; }
  }
  return out;
};
const monthName = (k: string) => new Date(`${k}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/* FN-5 / FN-6 (internal: includes holds and per-project totals) */
function MonthlyReport() {
  const months = monthsSince();
  const [month, setMonth] = useState(months[0]);
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setR(null);
    api<Report>(`/finance/report?month=${month}`)
      .then(setR)
      .catch((e) => setError(errorMessage(e)));
  }, [month]);
  return (
    <>
      <div className="filters">
        <SelectField label="Month" value={month} onChange={(e) => setMonth(e.target.value)} options={months.map((m) => ({ value: m, label: monthName(m) }))} />
        {r && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() =>
              download(
                `tbh-one-finance-${r.month}.csv`,
                csv([["Section", "Item", "Income (NGN)", "Contributions"], ...r.by_category.map((c) => ["Category", c.category, c.income_naira, ""]), ...r.by_project.map((p) => ["Project", p.project, p.income_naira, p.contributions]), ["Total", "Counted", r.income_naira, ""], ["Total", "Held", r.held_naira, ""], ["Total", "Rejected", r.rejected_naira, ""]]),
                "text/csv",
              )
            }
          >
            <Download size={16} aria-hidden /> Download CSV
          </button>
        )}
      </div>
      {error && <Notice tone="danger" title="The report could not be loaded">{error}</Notice>}
      {!r && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {r && (
        <>
          <Kpis
            items={[
              { label: "Counted income", value: naira(r.income_naira) },
              { label: "Held", value: naira(r.held_naira), tone: r.held_naira ? "warn" : undefined },
              { label: "Rejected", value: naira(r.rejected_naira) },
              { label: "Spent (payouts released)", value: naira(r.spend_naira ?? 0) },
            ]}
          />
          <Grid>
            <Panel title="By category (public report)">
              <table className="ctable">
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    <th scope="col" className="num">Income</th>
                    <th scope="col" className="num">Spent</th>
                  </tr>
                </thead>
                <tbody>
                  {r.by_category.map((c) => (
                    <tr key={c.category}>
                      <th scope="row">{c.category}</th>
                      <td className="num">{naira(c.income_naira)}</td>
                      <td className="num">{naira(c.spend_naira ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="small muted">The same figures appear on the public Transparency page, without holds.</p>
            </Panel>
            <Panel title="By project (internal)">
              {r.by_project.length ? (
                <table className="ctable">
                  <tbody>
                    {r.by_project.map((p) => (
                      <tr key={p.project}>
                        <th scope="row">{p.project}</th>
                        <td className="num">{naira(p.income_naira)}</td>
                        <td className="num">{p.contributions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted">No counted income this month.</p>
              )}
            </Panel>
          </Grid>
        </>
      )}
    </>
  );
}
