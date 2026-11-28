"use client";

import { useEffect, useState } from "react";
import { Download, MailWarning, Trash2 } from "lucide-react";
import { Grid, Panel } from "@/components/dashboard/kit";
import { Dialog } from "@/components/ui/Interactive";
import { SelectField, SubmitButton, TextField, isEmail } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { forgetSession, resendVerification, storeUser, type AccountUser, type ApiUser } from "@/lib/auth";
import { api, ApiError, errorMessage } from "@/lib/api";
import { LGA_LOAD_ERROR, useLgas } from "@/lib/geo";
import { localeMeta, locales } from "@/lib/i18n";
import { go } from "@/lib/navigate";
import { states } from "@/data/states";

const PLEDGES = [
  { value: "tell", label: "Tell One" },
  { value: "bring", label: "Bring One" },
  { value: "help", label: "Help One" },
];
const abroad = (c: string) => c.trim() !== "" && c.trim().toLowerCase() !== "nigeria";

/** Shown until the email address is confirmed, with a button for a new link. */
export function EmailNotice({ user }: { user: AccountUser }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (user.emailVerified) return null;
  return (
    <Notice tone="warn" title="Please confirm your email address">
      <MailWarning size={16} aria-hidden /> We sent a link to <strong>{user.email}</strong>. Confirming it lets you reset your password if you ever forget it.{" "}
      {msg ? (
        <span role="status">{msg}</span>
      ) : (
        <button
          type="button"
          className="linklike"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              setMsg(await resendVerification());
            } catch (e) {
              setMsg(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Send a new link
        </button>
      )}
    </Notice>
  );
}

/** PATCH /me. Changing the email address needs the current password (the server checks it). */
export function ProfileForm({ user }: { user: AccountUser }) {
  const toast = useToast();
  const initial = {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    language: user.language,
    country: user.country ?? "",
    state: user.stateSlug ?? "",
    lga: user.lgaSlug ?? "",
    ward: user.ward ?? "",
    pledge: user.firstAction ?? "",
  };
  const [f, setF] = useState(initial);
  const [currentPassword, setCurrentPassword] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { status: lgaStatus, options: lgaOptions } = useLgas(f.state);
  const up = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const emailChanged = f.email.trim().toLowerCase() !== user.email.toLowerCase();
  const away = abroad(f.country);

  return (
    <Panel title="Your profile">
      <form
        className="form-grid"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const x: Record<string, string> = {};
          if (!f.firstName.trim()) x.firstName = "Enter your first name.";
          if (!f.lastName.trim()) x.lastName = "Enter your last name.";
          if (!isEmail(f.email)) x.email = "Enter a valid email address.";
          if (emailChanged && !currentPassword) x.current_password = "Enter your current password to change your email address.";
          if (!away && !f.state) x.state = "Choose the state where you live.";
          if (f.state && !f.lga && !away) x.lga = "Choose your LGA.";
          setErr(x);
          if (Object.keys(x).length) return;
          setBusy(true);
          try {
            const body: Record<string, unknown> = {
              first_name: f.firstName.trim(),
              last_name: f.lastName.trim(),
              language: f.language,
              country: f.country.trim() || null,
              state: f.state || null,
              lga: f.lga || null,
              ward: f.ward.trim() || null,
              first_action: f.pledge || null,
              phone: f.phone.trim() || null,
            };
            if (emailChanged) Object.assign(body, { email: f.email.trim(), current_password: currentPassword });
            const r = await api<{ user: ApiUser }>("/me", { method: "PATCH", body });
            storeUser(r.user);
            setCurrentPassword("");
            toast(emailChanged ? "Saved. We sent a confirmation link to your new email address." : "Profile saved");
          } catch (er) {
            if (er instanceof ApiError && er.status === 422) {
              const fe = er.fieldErrors();
              setErr({ ...fe, firstName: fe.first_name, lastName: fe.last_name, pledge: fe.first_action });
            } else setErr({ form: errorMessage(er) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {err.form && (
          <Notice tone="danger" title="Couldn't save">
            {err.form}
          </Notice>
        )}
        <div className="form-grid form-grid-2">
          <TextField label="First name" autoComplete="given-name" value={f.firstName} onChange={(e) => up("firstName", e.target.value)} error={err.firstName} required maxLength={60} />
          <TextField label="Last name" autoComplete="family-name" value={f.lastName} onChange={(e) => up("lastName", e.target.value)} error={err.lastName} required maxLength={60} />
          <TextField label="Email address" type="email" autoComplete="email" value={f.email} onChange={(e) => up("email", e.target.value)} error={err.email} required />
          <TextField label="Phone number" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => up("phone", e.target.value)} error={err.phone} hint="Include the country code if you live outside Nigeria." />
          {emailChanged && (
            <TextField label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} error={err.current_password} required hint="Needed to change your email address." className="span-2" />
          )}
          <TextField label="Country you live in" value={f.country} onChange={(e) => up("country", e.target.value)} placeholder="Nigeria" hint="Leave empty if you live in Nigeria." error={err.country} maxLength={80} />
          <SelectField label="Preferred language" value={f.language} onChange={(e) => up("language", e.target.value)} options={locales.map((l) => ({ value: l, label: localeMeta[l].native }))} />
          <SelectField
            label={away ? "Your family's state at home (optional)" : "State"}
            value={f.state}
            onChange={(e) => setF((s) => ({ ...s, state: e.target.value, lga: "" }))}
            options={states.map((s) => ({ value: s.slug, label: s.name }))}
            placeholder="Choose a state"
            error={err.state}
            required={!away}
          />
          <SelectField
            label={away ? "Your family's LGA (optional)" : "Local government area (LGA)"}
            value={f.lga}
            onChange={(e) => up("lga", e.target.value)}
            options={lgaOptions}
            placeholder={!f.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Choose an LGA"}
            disabled={!f.state || lgaStatus === "loading"}
            error={err.lga ?? (lgaStatus === "error" ? LGA_LOAD_ERROR : undefined)}
            required={!away}
          />
          <TextField label="Ward (optional)" value={f.ward} onChange={(e) => up("ward", e.target.value)} error={err.ward} maxLength={120} />
          <SelectField label="Your first action" value={f.pledge} onChange={(e) => up("pledge", e.target.value)} options={PLEDGES} placeholder="Not chosen" error={err.pledge} />
        </div>
        <div className="form-actions">
          <SubmitButton busy={busy}>Save profile</SubmitButton>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setF(initial); setErr({}); setCurrentPassword(""); }}>
            Undo changes
          </button>
        </div>
      </form>
    </Panel>
  );
}

type Consent = { purpose: string; granted: boolean; granted_at: string | null; withdrawn_at: string | null; policy_version: string };
const CONSENT_TEXT: Record<string, { title: string; text: string }> = {
  membership: { title: "Membership", text: "Needed for your account. To withdraw it, delete your account below." },
  sms_whatsapp: { title: "SMS and WhatsApp updates", text: "Event reminders and campaign updates, at most a few a day." },
  ai_calls: { title: "AI calls", text: "The automated TBH One AI Call Agent may call you with voter information." },
  photos: { title: "Photos", text: "Photos of you at TBH One events may be used in the gallery and on social media." },
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "");

/** GET /me/consents and PUT /me/consents/{purpose}. Each purpose is separate (NDPA 2023). */
export function ConsentsPanel() {
  const toast = useToast();
  const [rows, setRows] = useState<Consent[] | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  useEffect(() => {
    api<{ consents: Consent[] }>("/me/consents")
      .then((r) => setRows(r.consents))
      .catch((e) => setError(errorMessage(e)));
  }, []);
  return (
    <Panel title="Your consents">
      {error && <Notice tone="danger" title="Couldn't load your consents">{error}</Notice>}
      {!rows && !error && <p className="small muted" aria-busy="true">Loading…</p>}
      {rows?.map((c) => {
        const t = CONSENT_TEXT[c.purpose] ?? { title: c.purpose, text: "" };
        const fixed = c.purpose === "membership";
        return (
          <label key={c.purpose} className="switch">
            <span>
              <strong>{t.title}</strong>
              <span className="small muted">
                {t.text}
                {c.granted && c.granted_at ? ` Given ${when(c.granted_at)}.` : c.withdrawn_at ? ` Withdrawn ${when(c.withdrawn_at)}.` : ""}
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={c.granted}
              disabled={fixed || saving === c.purpose}
              onChange={async (e) => {
                const granted = e.target.checked;
                const before = c;
                // Move the switch at once; put it back if the server refuses.
                setRows((all) => all?.map((x) => (x.purpose === c.purpose ? { ...x, granted } : x)) ?? null);
                setSaving(c.purpose);
                try {
                  const r = await api<{ consent: Consent }>(`/me/consents/${c.purpose}`, { method: "PUT", body: { granted } });
                  setRows((all) => all?.map((x) => (x.purpose === c.purpose ? r.consent : x)) ?? null);
                  toast(granted ? `${t.title}: consent given` : `${t.title}: consent withdrawn`);
                } catch (er) {
                  setRows((all) => all?.map((x) => (x.purpose === c.purpose ? before : x)) ?? null);
                  toast(`Not saved: ${errorMessage(er)}`);
                } finally {
                  setSaving("");
                }
              }}
            />
          </label>
        );
      })}
      <p className="small muted">Every change is recorded with the date and the version of the privacy notice.</p>
    </Panel>
  );
}

/** PUT /me/password. Other devices are signed out by the server. */
export function PasswordPanel() {
  const toast = useToast();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  return (
    <Panel title="Change your password">
      <form
        className="form-grid"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const x: Record<string, string> = {};
          if (!cur) x.current_password = "Enter your current password.";
          if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) x.password = "Use at least 8 characters, with letters and numbers.";
          if (pw2 !== pw) x.password_confirmation = "The two passwords don't match.";
          setErr(x);
          if (Object.keys(x).length) return;
          setBusy(true);
          try {
            const r = await api<{ message: string }>("/me/password", { method: "PUT", body: { current_password: cur, password: pw, password_confirmation: pw2 } });
            setCur("");
            setPw("");
            setPw2("");
            toast(r.message);
          } catch (er) {
            setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {err.form && <Notice tone="danger" title="Couldn't change the password">{err.form}</Notice>}
        <TextField label="Current password" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} error={err.current_password} required />
        <TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err.password} required hint="At least 8 characters, with letters and numbers." />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={err.password_confirmation} required />
        <SubmitButton busy={busy}>Change password</SubmitButton>
        <p className="small muted">Other phones and computers signed in to your account are signed out.</p>
      </form>
    </Panel>
  );
}

/** GET /me/export (a JSON file of everything held about you) and DELETE /me (immediate, needs the password). */
export function DataPanel({ user, doneHref = "/logout" }: { user: AccountUser; doneHref?: string }) {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  return (
    <Panel title="Your data">
      <p className="small">Download a copy of everything TBH One holds about you, or delete your account. Both happen straight away (Nigeria Data Protection Act 2023).</p>
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-outline"
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              const data = await api<unknown>("/me/export");
              const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = "tbh-one-my-data.json";
              a.click();
              URL.revokeObjectURL(url);
              toast("Your data file has downloaded");
            } catch (e) {
              toast(errorMessage(e));
            } finally {
              setExporting(false);
            }
          }}
        >
          <Download size={16} aria-hidden /> Download my data
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
          <Trash2 size={16} aria-hidden /> Delete my account
        </button>
      </div>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Delete your account?"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
              Keep my account
            </button>
            <button type="submit" form="delete-account" className="btn btn-danger" disabled={busy}>
              Delete my account now
            </button>
          </>
        }
      >
        <form
          id="delete-account"
          className="form-grid"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const x: Record<string, string> = {};
            if (confirm !== "DELETE") x.confirm = "Type DELETE in capital letters to confirm.";
            if (!pw) x.password = "Enter your password.";
            setErr(x);
            if (Object.keys(x).length) return;
            setBusy(true);
            try {
              await api("/me", { method: "DELETE", body: { confirm, password: pw } });
              forgetSession();
              go(`${doneHref}?account=deleted`);
            } catch (er) {
              setBusy(false);
              setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
            }
          }}
        >
          <p>
            Your profile, consents, points, role applications and volunteer applications are deleted <strong>immediately</strong>, and you are signed out everywhere. This cannot be undone.
          </p>
          <p className="small muted">
            Safeguarding reports you made under your name are kept, as the law requires. Contribution records are kept in the finance ledger. Signed in as {user.email}.
          </p>
          {err.form && <Notice tone="danger" title="Couldn't delete the account">{err.form}</Notice>}
          <TextField label="Type DELETE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={err.confirm} autoComplete="off" required />
          <TextField label="Your password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err.password} required />
        </form>
      </Dialog>
    </Panel>
  );
}

/** Profile & privacy (SH-5, SH-13): everything on one screen. */
export function ProfileAndPrivacy({ user }: { user: AccountUser }) {
  return (
    <>
      <EmailNotice user={user} />
      <ProfileForm key={`${user.id}-${user.email}`} user={user} />
      <Grid>
        <ConsentsPanel />
        <PasswordPanel />
      </Grid>
      <DataPanel user={user} />
    </>
  );
}
