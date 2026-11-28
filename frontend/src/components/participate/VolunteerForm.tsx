"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HandHeart } from "lucide-react";
import { CheckField, FormSuccess, SelectField, SubmitButton, TextArea, TextField, isEmail } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { currentUser } from "@/lib/auth";
import { api, ApiError, errorMessage } from "@/lib/api";
import { LGA_LOAD_ERROR, useLgas } from "@/lib/geo";
import { states } from "@/data/states";

type Options = { interest: string[]; availability: string[]; method: string[] };

/**
 * Volunteer application (no account needed): POST /volunteers. The choices come from GET /volunteers/options, so the
 * form offers exactly what the server accepts. Stored by TBH One only; not sent to any CRM or other organisation.
 */
export function VolunteerForm({ privacyHref = "/privacy" }: { privacyHref?: string }) {
  const [opt, setOpt] = useState<Options | null>(null);
  const [optError, setOptError] = useState("");
  const [f, setF] = useState({ first: "", last: "", email: "", phone: "", interest: "", availability: "", method: "", state: "", lga: "", skills: "", motivation: "", website: "" });
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const { status: lgaStatus, options: lgaOptions } = useLgas(f.state);
  const up = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<Options>("/volunteers/options", { token: null })
      .then(setOpt)
      .catch((e) => setOptError(errorMessage(e)));
    // A signed-in member does not retype what we already know.
    const u = currentUser();
    if (u) setF((s) => ({ ...s, first: u.firstName, last: u.lastName, email: u.email, phone: u.phone, state: u.stateSlug ?? "", lga: u.lgaSlug ?? "" }));
  }, []);

  if (done)
    return (
      <div className="form-panel" role="status">
        <FormSuccess title="Thank you for volunteering">{done}</FormSuccess>
      </div>
    );

  return (
    <form
      className="form-panel"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const x: Record<string, string> = {};
        if (!f.first.trim()) x.first_name = "Enter your first name.";
        if (!f.last.trim()) x.last_name = "Enter your last name.";
        if (!isEmail(f.email)) x.email = "Enter your email address.";
        if (f.phone.replace(/\D/g, "").length < 8) x.phone = "Enter your phone number, for example 0803 123 4567.";
        if (!f.interest) x.interest = "Choose how you would like to help.";
        if (!f.availability) x.availability = "Choose your availability.";
        if (!f.method) x.method = "Choose in person, online or both.";
        if (!f.state) x.state = "Choose your state.";
        if (!f.lga) x.lga = "Choose your LGA.";
        if (!adult) x.adult_confirmed = "Volunteers must be 18 or over.";
        if (!consent) x.consent = "Please agree to how we use your details.";
        setErr(x);
        if (Object.keys(x).length) return;
        setBusy(true);
        try {
          const r = await api<{ message: string }>("/volunteers", {
            method: "POST",
            body: {
              first_name: f.first.trim(),
              last_name: f.last.trim(),
              email: f.email.trim(),
              phone: f.phone.trim(),
              interest: f.interest,
              availability: f.availability,
              method: f.method,
              state: f.state,
              lga: f.lga,
              skills: f.skills.trim() || undefined,
              motivation: f.motivation.trim() || undefined,
              adult_confirmed: adult,
              consent,
              website: f.website, // hidden field: real people leave it empty
            },
          });
          setDone(r.message);
        } catch (er) {
          setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
        } finally {
          setBusy(false);
        }
      }}
    >
      {optError && <Notice tone="danger" title="The form could not be loaded">{optError}</Notice>}
      {err.form && <Notice tone="danger" title="Your application was not sent">{err.form}</Notice>}
      <div className="form-grid form-grid-2">
        <TextField label="First name" autoComplete="given-name" value={f.first} onChange={(e) => up("first", e.target.value)} error={err.first_name} required maxLength={40} />
        <TextField label="Last name" autoComplete="family-name" value={f.last} onChange={(e) => up("last", e.target.value)} error={err.last_name} required maxLength={80} />
        <TextField label="Email address" type="email" autoComplete="email" value={f.email} onChange={(e) => up("email", e.target.value)} error={err.email} required />
        <TextField label="Phone number" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => up("phone", e.target.value)} error={err.phone} required />
        <SelectField label="How would you like to help?" value={f.interest} onChange={(e) => up("interest", e.target.value)} options={opt?.interest ?? []} placeholder={opt ? "Choose one" : "Loading…"} error={err.interest} required />
        <SelectField label="When are you available?" value={f.availability} onChange={(e) => up("availability", e.target.value)} options={opt?.availability ?? []} placeholder={opt ? "Choose one" : "Loading…"} error={err.availability} required />
        <SelectField label="In person or online?" value={f.method} onChange={(e) => up("method", e.target.value)} options={opt?.method ?? []} placeholder={opt ? "Choose one" : "Loading…"} error={err.method} required />
        <SelectField label="State" value={f.state} onChange={(e) => setF((s) => ({ ...s, state: e.target.value, lga: "" }))} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder="Choose a state" error={err.state} required />
        <SelectField
          label="Local government area (LGA)"
          value={f.lga}
          onChange={(e) => up("lga", e.target.value)}
          options={lgaOptions}
          placeholder={!f.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Choose an LGA"}
          disabled={!f.state || lgaStatus === "loading"}
          error={err.lga ?? (lgaStatus === "error" ? LGA_LOAD_ERROR : undefined)}
          required
        />
        <TextArea label="Skills you can offer (optional)" value={f.skills} onChange={(e) => up("skills", e.target.value)} error={err.skills} maxLength={2000} className="span-2" />
        <TextArea label="Why do you want to volunteer? (optional)" value={f.motivation} onChange={(e) => up("motivation", e.target.value)} error={err.motivation} maxLength={2000} className="span-2" />
      </div>
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>
          Leave this empty
          <input type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => up("website", e.target.value)} />
        </label>
      </div>
      <CheckField label={<strong>I am 18 or over.</strong>} checked={adult} onChange={(e) => setAdult(e.target.checked)} error={err.adult_confirmed} />
      <CheckField
        label={
          <>
            TBH One may store these details and contact me about volunteering. They are kept by TBH One only and are not shared with any other organisation (<Link href={privacyHref}>Privacy Policy</Link>).
          </>
        }
        checked={consent}
        onChange={(e) => setConsent(e.target.checked)}
        error={err.consent}
      />
      <p className="small muted">We never ask how you will vote, for your voter&apos;s card (PVC) number or your polling unit.</p>
      <div className="form-actions">
        <SubmitButton busy={busy} disabled={!opt}>
          <HandHeart size={16} aria-hidden /> Volunteer with TBH One
        </SubmitButton>
      </div>
    </form>
  );
}
