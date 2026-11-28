"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Panel, type Tone } from "@/components/dashboard/kit";
import { Dialog } from "@/components/ui/Interactive";
import { SelectField, TextArea } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError, errorMessage } from "@/lib/api";
import { watTime } from "@/dashboards/common";

/** GET /admin/role-applications (the server scopes it: National sees all; a state coordinator, street and ward leaders in their state). */
export type AdminApplication = {
  id: number;
  role: string;
  role_label: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  state: string | null;
  lga: string | null;
  scope_label: string | null;
  motivation: string;
  experience: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  applicant: { id: number; name: string; email: string; phone: string | null; email_verified: boolean; member_since: string | null } | null;
};

const STATUS: Record<AdminApplication["status"], { label: string; tone: Tone }> = {
  pending: { label: "Waiting for a decision", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Not approved", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "muted" },
};

export function usePendingApplications() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    api<{ applications: AdminApplication[] }>("/admin/role-applications?status=pending")
      .then((r) => setCount(r.applications.length))
      .catch(() => setCount(null));
  }, []);
  return count;
}

/** Applications for roles above Member, with approve / reject. Nobody can decide their own application (checked by the server). */
export function RoleApplicationsQueue({ title = "Role applications", intro }: { title?: string; intro?: string }) {
  const toast = useToast();
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState<AdminApplication[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<AdminApplication | null>(null);
  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setRows(null);
    api<{ applications: AdminApplication[] }>(`/admin/role-applications?status=${status}`)
      .then((r) => {
        setRows(r.applications);
        setError("");
      })
      .catch((e) => setError(errorMessage(e)));
  }, [status]);
  useEffect(load, [load]);

  return (
    <Panel title={title}>
      {intro && <p className="small">{intro}</p>}
      <div className="filters">
        <SelectField
          label="Show"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: "pending", label: "Waiting for a decision" },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Not approved" },
            { value: "all", label: "All applications" },
          ]}
        />
      </div>
      {error && <Notice tone="danger" title="Applications could not be loaded">{error}</Notice>}
      {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {rows && !rows.length && <EmptyState title={status === "pending" ? "No applications waiting" : "No applications"} text="Applications sent from member dashboards appear here." />}
      {!!rows?.length && (
        <ul className="rows">
          {rows.map((a) => (
            <li key={a.id}>
              <span className="row-main">
                <strong>
                  {a.applicant?.name ?? "Deleted account"} · {a.role_label}
                </strong>
                <span className="small muted">
                  {[a.scope_label, a.lga, a.state].filter(Boolean).join(", ") || "No area"} · applied {watTime(a.created_at)}
                  {a.applicant && !a.applicant.email_verified ? " · email not confirmed" : ""}
                </span>
              </span>
              <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => {
                  setOpen(a);
                  setDecision("approve");
                  setNote("");
                  setErr({});
                }}
              >
                {a.status === "pending" ? "Review" : "View"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={!!open}
        onClose={() => !busy && setOpen(null)}
        title={open ? `${open.role_label}: ${open.applicant?.name ?? "Deleted account"}` : ""}
        footer={
          open?.status === "pending" ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" form="decide-application" className={decision === "reject" ? "btn btn-danger" : "btn btn-primary"} disabled={busy} aria-busy={busy}>
                {decision === "approve" ? "Approve" : "Reject"}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(null)}>
              Close
            </button>
          )
        }
      >
        {open && (
          <form
            id="decide-application"
            className="form-grid"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (decision === "reject" && !note.trim()) return setErr({ note: "Give the applicant a short reason." });
              setBusy(true);
              try {
                const r = await api<{ message: string }>(`/admin/role-applications/${open.id}/decide`, { method: "POST", body: { decision, note: note.trim() || undefined } });
                toast(r.message);
                setOpen(null);
                load();
              } catch (er) {
                setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
              } finally {
                setBusy(false);
              }
            }}
          >
            <dl className="kv">
              <dt>Email</dt>
              <dd>
                {open.applicant ? <a href={`mailto:${open.applicant.email}`}>{open.applicant.email}</a> : "–"}
                {open.applicant && !open.applicant.email_verified ? " (not confirmed)" : ""}
              </dd>
              <dt>Phone</dt>
              <dd>{open.applicant?.phone ?? "–"}</dd>
              <dt>Member since</dt>
              <dd>{open.applicant?.member_since ?? "–"}</dd>
              <dt>Area</dt>
              <dd>{[open.scope_label, open.lga, open.state].filter(Boolean).join(", ") || "–"}</dd>
            </dl>
            <h3>Why they applied</h3>
            <p style={{ whiteSpace: "pre-line" }}>{open.motivation}</p>
            {open.experience && (
              <>
                <h3>Experience</h3>
                <p style={{ whiteSpace: "pre-line" }}>{open.experience}</p>
              </>
            )}
            {open.review_note && <Notice title="Reviewer's note">{open.review_note}</Notice>}
            {open.status === "pending" && (
              <>
                {err.form && <Notice tone="danger" title="Not saved">{err.form}</Notice>}
                <p className="small">Approve only after the vetting checks (identity and references). Approving adds the role and signs the person out, so their next sign-in needs the emailed code.</p>
                <SelectField label="Decision" value={decision} onChange={(e) => setDecision(e.target.value as "approve" | "reject")} options={[{ value: "approve", label: "Approve" }, { value: "reject", label: "Reject" }]} />
                <TextArea label={decision === "reject" ? "Reason (sent to the applicant)" : "Note to the applicant (optional)"} value={note} onChange={(e) => setNote(e.target.value)} error={err.note ?? err.decision} maxLength={1000} required={decision === "reject"} />
              </>
            )}
          </form>
        )}
      </Dialog>
    </Panel>
  );
}
