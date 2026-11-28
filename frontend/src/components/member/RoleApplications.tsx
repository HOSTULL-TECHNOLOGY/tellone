"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Grid, Panel, type Tone } from "@/components/dashboard/kit";
import { CheckField, SelectField, SubmitButton, TextArea, TextField } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import type { AccountUser } from "@/lib/auth";
import { api, ApiError, errorMessage } from "@/lib/api";
import { LGA_LOAD_ERROR, useLgas } from "@/lib/geo";
import { states } from "@/data/states";

type Application = {
  id: number;
  role: string;
  role_label: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  state: string | null;
  lga: string | null;
  scope_label: string | null;
  motivation: string;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};
type Applyable = { role: string; label: string; scope: "lga" | "state" | "country" | null };

// Ward leaders apply through the careers page (Wave rules: one leader per ward, waiting list), not this general form.
const NOT_HERE = ["ward-leader"];
const STATUS: Record<Application["status"], { label: string; tone: Tone }> = {
  pending: { label: "Being reviewed", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Not approved", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "muted" },
};
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }) : "");

/** MB-14: apply for a role above Member. Vetting and the decision happen in the National or state dashboard. */
export function RoleApplications({ user, careersHref = "/careers/ward-leaders", conductHref = "/code-of-conduct" }: { user: AccountUser; careersHref?: string; conductHref?: string }) {
  const toast = useToast();
  const [apps, setApps] = useState<Application[] | null>(null);
  const [roles, setRoles] = useState<Applyable[]>([]);
  const [loadError, setLoadError] = useState("");
  const [f, setF] = useState({ role: "", state: user.stateSlug ?? "", lga: user.lgaSlug ?? "", scope: "", motivation: "", experience: "", conduct: false, vetting: false });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [withdrawing, setWithdrawing] = useState<number | null>(null);
  const { status: lgaStatus, options: lgaOptions } = useLgas(f.state);

  const load = () =>
    api<{ applications: Application[]; applyable: Applyable[] }>("/me/role-applications")
      .then((r) => {
        setApps(r.applications);
        setRoles(r.applyable.filter((x) => !NOT_HERE.includes(x.role)));
      })
      .catch((e) => setLoadError(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);

  const scope = roles.find((r) => r.role === f.role)?.scope ?? null;
  const held = new Set(user.roles as string[]);
  const pendingRoles = new Set((apps ?? []).filter((a) => a.status === "pending").map((a) => a.role));
  const options = roles.filter((r) => !held.has(r.role)).map((r) => ({ value: r.role, label: pendingRoles.has(r.role) ? `${r.label} (application being reviewed)` : r.label }));

  return (
    <Grid>
      <Panel title="Apply for a role">
        <p className="small">
          Roles are added to your account after vetting. Leader and staff roles need a second sign-in step each time (a code we email you).{" "}
          <strong>Ward leaders</strong> apply through the <Link href={careersHref}>ward leader page</Link>.
        </p>
        {loadError && <Notice tone="danger" title="Couldn't load the roles">{loadError}</Notice>}
        <form
          className="form-grid"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const x: Record<string, string> = {};
            if (!f.role) x.role = "Choose a role.";
            if (scope === "lga" && !f.state) x.state = "Choose the state you would lead in.";
            if (scope === "lga" && !f.lga) x.lga = "Choose the LGA you would lead in.";
            if ((scope === "lga" || scope === "country") && !f.scope.trim()) x.scope_label = scope === "country" ? "Enter the country of your chapter." : "Enter your ward and street.";
            if (f.motivation.trim().length < 20) x.motivation = "Tell us a little more (at least 20 characters).";
            if (!f.conduct) x.conduct_accepted = "Please accept the Code of Conduct.";
            if (!f.vetting) x.vetting_consent = "Please agree to the vetting checks.";
            setErr(x);
            if (Object.keys(x).length) return;
            setBusy(true);
            try {
              const r = await api<{ message: string }>("/me/role-applications", {
                method: "POST",
                body: {
                  role: f.role,
                  state: scope === "lga" ? f.state : undefined,
                  lga: scope === "lga" ? f.lga : undefined,
                  scope_label: f.scope.trim() || undefined,
                  motivation: f.motivation.trim(),
                  experience: f.experience.trim() || undefined,
                  conduct_accepted: f.conduct,
                  vetting_consent: f.vetting,
                },
              });
              toast(r.message);
              setF((s) => ({ ...s, role: "", scope: "", motivation: "", experience: "", conduct: false, vetting: false }));
              await load();
            } catch (er) {
              setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
            } finally {
              setBusy(false);
            }
          }}
        >
          {err.form && <Notice tone="danger" title="Couldn't send the application">{err.form}</Notice>}
          <SelectField label="Role" required value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} placeholder={roles.length ? "Choose a role" : "Loading…"} options={options} error={err.role} />
          {scope === "lga" && (
            <div className="form-grid form-grid-2">
              <SelectField label="State you would lead in" required value={f.state} onChange={(e) => setF({ ...f, state: e.target.value, lga: "" })} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder="Choose a state" error={err.state} />
              <SelectField
                label="LGA"
                required
                value={f.lga}
                onChange={(e) => setF({ ...f, lga: e.target.value })}
                options={lgaOptions}
                placeholder={!f.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Choose an LGA"}
                disabled={!f.state || lgaStatus === "loading"}
                error={err.lga ?? (lgaStatus === "error" ? LGA_LOAD_ERROR : undefined)}
              />
            </div>
          )}
          {(scope === "lga" || scope === "country") && (
            <TextField label={scope === "country" ? "Country of your chapter" : "Your ward and street"} required value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })} error={err.scope_label} maxLength={120} />
          )}
          <TextArea label="Why you, and what you will do" required value={f.motivation} onChange={(e) => setF({ ...f, motivation: e.target.value })} error={err.motivation} maxLength={2000} />
          <TextArea label="Relevant experience (optional)" value={f.experience} onChange={(e) => setF({ ...f, experience: e.target.value })} error={err.experience} maxLength={2000} />
          <CheckField label={<>I accept the <Link href={conductHref}>Code of Conduct</Link>.</>} checked={f.conduct} onChange={(e) => setF({ ...f, conduct: e.target.checked })} error={err.conduct_accepted} />
          <CheckField label="I agree to the vetting checks (identity and references) before the role is added." checked={f.vetting} onChange={(e) => setF({ ...f, vetting: e.target.checked })} error={err.vetting_consent} />
          <SubmitButton busy={busy} disabled={!roles.length}>Send application</SubmitButton>
        </form>
      </Panel>
      <Panel title="My applications">
        {!apps && !loadError && <p className="small muted" aria-busy="true">Loading…</p>}
        {apps && !apps.length && <EmptyState title="No applications yet" text="When you apply for a role, you can follow it here. We also email you the decision." />}
        {!!apps?.length && (
          <ul className="rows">
            {apps.map((a) => (
              <li key={a.id}>
                <span className="row-main">
                  <strong>{a.role_label}</strong>
                  <span className="small muted">
                    Sent {day(a.created_at)}
                    {[a.scope_label, a.lga, a.state].filter(Boolean).length ? ` · ${[a.scope_label, a.lga, a.state].filter(Boolean).join(", ")}` : ""}
                    {a.reviewed_at ? ` · decided ${day(a.reviewed_at)}` : ""}
                  </span>
                  {a.review_note && <span className="small">Reviewer&apos;s note: {a.review_note}</span>}
                </span>
                <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
                {a.status === "pending" && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    disabled={withdrawing === a.id}
                    onClick={async () => {
                      setWithdrawing(a.id);
                      try {
                        await api(`/me/role-applications/${a.id}/withdraw`, { method: "POST" });
                        toast("Application withdrawn");
                        await load();
                      } catch (er) {
                        toast(errorMessage(er));
                      } finally {
                        setWithdrawing(null);
                      }
                    }}
                  >
                    Withdraw
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Grid>
  );
}
