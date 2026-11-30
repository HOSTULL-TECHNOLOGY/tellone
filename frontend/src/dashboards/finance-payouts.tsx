"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Grid, Panel, type Tone } from "@/components/dashboard/kit";
import { DataTable } from "@/components/ui/DataTable";
import { Dialog } from "@/components/ui/Interactive";
import { SelectField, SubmitButton, TextArea, TextField } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { naira, watTime } from "./common";

/**
 * FN-2 / FN-3 payout queue: request → approve (another person) → release (not the requester), with the bank transfer
 * reference. The server enforces every rule; this screen only offers the steps the signed-in user may take.
 */

type Payout = {
  id: number;
  reference: string;
  project_id: number;
  project: string | null;
  payee_name: string;
  payee_type: "supplier" | "leader" | "other";
  payee_account: string;
  invoice_ref: string;
  purpose: string;
  amount_naira: number;
  status: "requested" | "approved" | "released" | "rejected" | "cancelled";
  requested_by: string | null;
  requested_by_id: number;
  approved_by: string | null;
  approved_at: string | null;
  released_by: string | null;
  released_at: string | null;
  release_ref: string | null;
  decision_note: string | null;
  created_at: string;
};
type Project = { id: number; title: string; available_naira: number };

const STATUS: Record<Payout["status"], { label: string; tone: Tone }> = {
  requested: { label: "Waiting for approval", tone: "warn" },
  approved: { label: "Approved: to release", tone: "info" },
  released: { label: "Released (spent)", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "muted" },
};
const PAYEE: Record<Payout["payee_type"], string> = { supplier: "Supplier", leader: "Field leader", other: "Other" };

export function PayoutQueue() {
  const toast = useToast();
  const { user } = useSession();
  const me = user ? Number(user.id) : 0;
  const [data, setData] = useState<{ payouts: Payout[]; projects: Project[] } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Payout | null>(null);
  const load = useCallback(() => {
    api<{ payouts: Payout[]; projects: Project[] }>("/finance/payouts")
      .then((r) => {
        setData(r);
        setError("");
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const waiting = data?.payouts.filter((p) => p.status === "requested" || p.status === "approved") ?? [];
  return (
    <>
      <p className="small">
        Three steps and at least two people: one finance user requests a payout against an invoice, a different one approves it, and someone other than the requester releases it after making the bank transfer. Only released payouts count as spent on the public project page and the transparency report. Held money cannot be paid out.
      </p>
      {error && <Notice tone="danger" title="Payouts could not be loaded">{error}</Notice>}
      <Grid>
        <RequestPayout projects={data?.projects ?? []} onSaved={load} />
        <Panel title={`Waiting (${waiting.length})`}>
          {!data && !error && <p className="small muted" aria-busy="true">Loading…</p>}
          {data && !waiting.length && <EmptyState title="Nothing waiting" text="Payouts waiting for approval or release appear here." />}
          {!!waiting.length && (
            <ul className="rows">
              {waiting.map((p) => (
                <li key={p.id}>
                  <span className="row-main">
                    <strong>
                      {naira(p.amount_naira)} · {p.payee_name}
                    </strong>
                    <span className="small muted">
                      {p.project} · {p.purpose} · requested by {p.requested_by ?? "–"}
                    </span>
                  </span>
                  <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => setOpen(p)}>
                    Open
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </Grid>
      <Panel title="All payouts">
        {data && !data.payouts.length && <EmptyState title="No payouts yet" />}
        {!!data?.payouts.length && (
          <DataTable
            rows={data.payouts}
            rowKey={(p) => String(p.id)}
            caption="Every payout, newest first"
            pageSize={25}
            columns={[
              { key: "reference", header: "Reference", render: (p) => <button type="button" className="linklike" onClick={() => setOpen(p)}>{p.reference}</button> },
              { key: "project", header: "Project", render: (p) => p.project ?? "–", sortable: true },
              { key: "payee_name", header: "Payee", render: (p) => `${p.payee_name} (${PAYEE[p.payee_type]})`, sortable: true },
              { key: "amount_naira", header: "Amount", render: (p) => naira(p.amount_naira), value: (p) => p.amount_naira, align: "right", sortable: true },
              { key: "status", header: "Status", render: (p) => <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>, sortable: true },
              { key: "created_at", header: "Requested", render: (p) => watTime(p.created_at), sortable: true },
            ]}
          />
        )}
      </Panel>
      {open && (
        <PayoutDialog
          p={open}
          me={me}
          onClose={() => setOpen(null)}
          onDone={(msg) => {
            toast(msg);
            setOpen(null);
            load();
          }}
        />
      )}
    </>
  );
}

type Form = { project: string; payee: string; type: string; account: string; invoice: string; purpose: string; amount: string };
const empty: Form = { project: "", payee: "", type: "supplier", account: "", invoice: "", purpose: "", amount: "" };

function RequestPayout({ projects, onSaved }: { projects: Project[]; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<Form>(empty);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const up = (k: keyof Form, v: string) => setF((s) => ({ ...s, [k]: v }));
  const proj = projects.find((p) => String(p.id) === f.project);
  return (
    <Panel title="Request a payout">
      <form
        className="form-grid"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const x: Record<string, string> = {};
          if (!f.project) x.project_id = "Choose the project the money comes from.";
          if (f.payee.trim().length < 3) x.payee_name = "Who is paid?";
          if (f.account.trim().length < 6) x.payee_account = "Bank and account number.";
          if (f.invoice.trim().length < 2) x.invoice_ref = "Every payout needs an invoice or receipt reference.";
          if (f.purpose.trim().length < 10) x.purpose = "Say what the money pays for (at least 10 characters). This is shown publicly.";
          if (!/^\d+$/.test(f.amount) || Number(f.amount) < 1) x.amount_naira = "Enter the amount in naira.";
          else if (proj && Number(f.amount) > proj.available_naira) x.amount_naira = `Only ${naira(Math.max(0, proj.available_naira))} of this project's counted money is not yet committed.`;
          setErr(x);
          if (Object.keys(x).length) return;
          setBusy(true);
          try {
            await api("/finance/payouts", { method: "POST", body: { project_id: Number(f.project), payee_name: f.payee.trim(), payee_type: f.type, payee_account: f.account.trim(), invoice_ref: f.invoice.trim(), purpose: f.purpose.trim(), amount_naira: Number(f.amount) } });
            toast("Requested: another finance user must approve it");
            setF(empty);
            onSaved();
          } catch (er) {
            setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {err.form && <Notice tone="danger" title="Not requested">{err.form}</Notice>}
        <SelectField
          label="Project"
          value={f.project}
          onChange={(e) => up("project", e.target.value)}
          options={projects.map((p) => ({ value: String(p.id), label: `${p.title} (${naira(Math.max(0, p.available_naira))} available)` }))}
          placeholder={projects.length ? "Choose" : "No published projects"}
          error={err.project_id}
          required
        />
        <div className="form-grid form-grid-2">
          <TextField label="Payee" value={f.payee} onChange={(e) => up("payee", e.target.value)} error={err.payee_name} required maxLength={150} />
          <SelectField label="Payee is a" value={f.type} onChange={(e) => up("type", e.target.value)} options={[{ value: "supplier", label: "Supplier" }, { value: "leader", label: "Field leader" }, { value: "other", label: "Other" }]} />
          <TextField label="Bank and account number" value={f.account} onChange={(e) => up("account", e.target.value)} error={err.payee_account} required maxLength={120} hint="Finance only; never published." />
          <TextField label="Invoice or receipt reference" value={f.invoice} onChange={(e) => up("invoice", e.target.value)} error={err.invoice_ref} required maxLength={80} />
          <TextField label="Amount (₦)" inputMode="numeric" value={f.amount} onChange={(e) => up("amount", e.target.value.replace(/\D/g, ""))} error={err.amount_naira} required />
        </div>
        <TextArea label="What it pays for (shown publicly)" value={f.purpose} onChange={(e) => up("purpose", e.target.value)} error={err.purpose} required maxLength={300} hint="For example: Drilling and pump for the Ungwan Rimi borehole. The payee's name and bank details are never published." />
        <SubmitButton busy={busy}>Request payout</SubmitButton>
      </form>
    </Panel>
  );
}

function PayoutDialog({ p, me, onClose, onDone }: { p: Payout; me: number; onClose: () => void; onDone: (msg: string) => void }) {
  const mine = p.requested_by_id === me;
  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  const [note, setNote] = useState("");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (path: string, body: object | undefined, msg: string) => {
    setBusy(true);
    setErr("");
    try {
      await api(`/finance/payouts/${p.id}/${path}`, { method: "POST", body });
      onDone(msg);
    } catch (er) {
      const fe = er instanceof ApiError ? er.fieldErrors() : {};
      setErr(fe.decision ?? fe.release_ref ?? fe.note ?? fe.payout ?? errorMessage(er));
    } finally {
      setBusy(false);
    }
  };
  const footer =
    p.status === "requested" && !mine ? (
      <>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Close
        </button>
        <button type="submit" form="payout-act" className={decision === "reject" ? "btn btn-danger" : "btn btn-primary"} disabled={busy} aria-busy={busy}>
          {decision === "approve" ? "Approve" : "Reject"}
        </button>
      </>
    ) : p.status === "approved" && !mine ? (
      <>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Close
        </button>
        <button type="submit" form="payout-act" className="btn btn-primary" disabled={busy} aria-busy={busy}>
          Mark as released
        </button>
      </>
    ) : p.status === "requested" && mine ? (
      <>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Close
        </button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => act("cancel", undefined, "Payout cancelled")}>
          Cancel my request
        </button>
      </>
    ) : (
      <button type="button" className="btn btn-ghost" onClick={onClose}>
        Close
      </button>
    );
  return (
    <Dialog open onClose={() => !busy && onClose()} title={`${p.reference}: ${naira(p.amount_naira)} to ${p.payee_name}`} footer={footer}>
      <dl className="kv">
        <dt>Status</dt>
        <dd>
          <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
        </dd>
        <dt>Project</dt>
        <dd>{p.project ?? "–"}</dd>
        <dt>Pays for (public)</dt>
        <dd>{p.purpose}</dd>
        <dt>Payee</dt>
        <dd>
          {p.payee_name} ({PAYEE[p.payee_type]}) · {p.payee_account}
        </dd>
        <dt>Invoice</dt>
        <dd>{p.invoice_ref}</dd>
        <dt>Requested by</dt>
        <dd>
          {p.requested_by ?? "–"} on {watTime(p.created_at)}
        </dd>
        {p.approved_by && (
          <>
            <dt>{p.status === "rejected" ? "Rejected by" : "Approved by"}</dt>
            <dd>
              {p.approved_by} on {watTime(p.approved_at)}
              {p.decision_note ? ` · “${p.decision_note}”` : ""}
            </dd>
          </>
        )}
        {p.released_by && (
          <>
            <dt>Released by</dt>
            <dd>
              {p.released_by} on {watTime(p.released_at)} · bank ref {p.release_ref}
            </dd>
          </>
        )}
      </dl>
      {mine && (p.status === "requested" || p.status === "approved") && (
        <Notice tone="info" title="Two-person rule">
          You requested this payout, so someone else must {p.status === "requested" ? "approve" : "release"} it.
        </Notice>
      )}
      {err && <Notice tone="danger" title="Not done">{err}</Notice>}
      {p.status === "requested" && !mine && (
        <form
          id="payout-act"
          className="form-grid"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim().length < 5) return setErr("Record what you checked (at least 5 characters).");
            act("decide", { decision, note: note.trim() }, decision === "approve" ? "Approved: ready to release" : "Rejected");
          }}
        >
          <SelectField label="Decision" value={decision} onChange={(e) => setDecision(e.target.value as "approve" | "reject")} options={[{ value: "approve", label: "Approve (invoice and amount checked)" }, { value: "reject", label: "Reject" }]} />
          <TextArea label="What you checked (recorded)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} required />
        </form>
      )}
      {p.status === "approved" && !mine && (
        <form
          id="payout-act"
          className="form-grid"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (ref.trim().length < 3) return setErr("Give the bank transfer reference.");
            act("release", { release_ref: ref.trim() }, "Released: it now counts as spent");
          }}
        >
          <TextField label="Bank transfer reference" value={ref} onChange={(e) => setRef(e.target.value)} required maxLength={80} hint="Make the transfer first, then record its reference here." />
        </form>
      )}
    </Dialog>
  );
}
