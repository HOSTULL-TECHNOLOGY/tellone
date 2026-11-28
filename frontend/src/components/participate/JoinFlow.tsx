"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AlertCircle, Download, HandCoins, LayoutDashboard, MailCheck } from "lucide-react";
import { CheckField, SelectField, SubmitButton, TextField, isEmail } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { memberRef, register, type AccountUser, type RegisterPayload } from "@/lib/auth";
import { api, ApiError, errorMessage } from "@/lib/api";
import { states } from "@/data/states";
import { href, localeMeta, locales, type Locale } from "@/lib/i18n";

type Step = 0 | 1 | 2;
const STEPS = ["Your account", "Where you live", "Consent"];

const PLEDGES = [
  { v: "tell", label: "Tell One", text: "I live abroad and will tell my family at home." },
  { v: "bring", label: "Bring One", text: "I will bring one friend who is on the fence." },
  { v: "help", label: "Help One", text: "I will support one person or community in need." },
] as const;

// Which step shows each field the server may reject, so an error from the API opens the right step.
const FIELD_STEP: Record<string, Step> = {
  first_name: 0, last_name: 0, email: 0, phone: 0, password: 0, password_confirmation: 0,
  language: 1, country: 1, state: 1, lga: 1, ward: 1, first_action: 1, referral_code: 1,
  adult_confirmed: 2, terms_accepted: 2, consents: 2, "consents.membership": 2,
};
// API field names -> this form's field names
const FIELD_NAME: Record<string, string> = { first_name: "firstName", last_name: "lastName", password_confirmation: "password2", first_action: "pledge", adult_confirmed: "adult", terms_accepted: "terms", "consents.membership": "membership" };

const livesAbroad = (c: string) => c.trim() !== "" && c.trim().toLowerCase() !== "nigeria";

/**
 * Free membership sign-up (Concept Note §5): creates the account on the TBH One API (POST /auth/register).
 * NEVER asks for a PVC number, polling unit or voting intention (GR-1).
 */
export function JoinFlow({ locale, dashboardHref, fundHref }: { locale: Locale; dashboardHref: string; fundHref: string }) {
  const [step, setStep] = useState<Step>(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", password2: "", country: "", state: "", lga: "", ward: "", language: locale as string, pledge: "" });
  const [consent, setConsent] = useState({ membership: false, updates: false, ai: false, photos: false, adult: false, terms: false });
  const [lgas, setLgas] = useState<{ slug: string; name: string }[]>([]);
  const [lgaState, setLgaState] = useState<"idle" | "loading" | "error">("idle");
  const [done, setDone] = useState<{ user: AccountUser; emailSent: boolean } | null>(null);
  const [referral, setReferral] = useState("");

  const up = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const abroad = livesAbroad(f.country);

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{4,8}$/.test(ref)) setReferral(ref.toUpperCase());
  }, []);

  // LGAs come from the API so their names and slugs are exactly what the server accepts.
  useEffect(() => {
    setLgas([]);
    up("lga", "");
    if (!f.state) return setLgaState("idle");
    const ctl = new AbortController();
    setLgaState("loading");
    api<{ lgas: { slug: string; name: string }[] }>(`/geo/states/${encodeURIComponent(f.state)}/lgas`, { token: null, signal: ctl.signal })
      .then((r) => {
        setLgas(r.lgas);
        setLgaState("idle");
      })
      .catch((e) => {
        if ((e as Error)?.name !== "AbortError") setLgaState("error");
      });
    return () => ctl.abort();
  }, [f.state]);

  if (done) return <Welcome user={done.user} emailSent={done.emailSent} pledge={f.pledge} dashboardHref={dashboardHref} fundHref={fundHref} />;

  return (
    <div className="join">
      <ol className="stepper" aria-label="Sign-up progress">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={i < step ? "is-done" : undefined}>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <form
          className="form-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const x: Record<string, string> = {};
            if (!f.firstName.trim()) x.firstName = "Enter your first name.";
            if (!f.lastName.trim()) x.lastName = "Enter your last name.";
            if (!isEmail(f.email)) x.email = "Enter your email address. We send your confirmation and password links there.";
            if (f.phone.replace(/\D/g, "").length < 8) x.phone = "Enter your phone number, for example 0803 123 4567 or +44 7700 900123.";
            if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) x.password = "Use at least 8 characters, with letters and numbers.";
            if (f.password2 !== f.password) x.password2 = "The two passwords don't match.";
            setErr(x);
            if (!Object.keys(x).length) setStep(1);
          }}
        >
          <h2 className="join-h">Your account</h2>
          <p className="muted">Membership is free and open to every Nigerian aged 18 or over, at home or abroad. There are no dues.</p>
          <div className="form-grid form-grid-2">
            <TextField label="First name" autoComplete="given-name" value={f.firstName} onChange={(e) => up("firstName", e.target.value)} error={err.firstName} required maxLength={60} />
            <TextField label="Last name" autoComplete="family-name" value={f.lastName} onChange={(e) => up("lastName", e.target.value)} error={err.lastName} required maxLength={60} />
            <TextField label="Email address" type="email" autoComplete="email" value={f.email} onChange={(e) => up("email", e.target.value)} error={err.email} required hint="You sign in with it." />
            <TextField label="Phone number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" value={f.phone} onChange={(e) => up("phone", e.target.value)} error={err.phone} required hint="Outside Nigeria: include the country code, e.g. +44." />
            <TextField label="Password" type="password" autoComplete="new-password" value={f.password} onChange={(e) => up("password", e.target.value)} error={err.password} required hint="At least 8 characters, with letters and numbers." />
            <TextField label="Confirm password" type="password" autoComplete="new-password" value={f.password2} onChange={(e) => up("password2", e.target.value)} error={err.password2} required />
          </div>
          <p className="small muted">
            Already a member? <Link href={href(locale, "/login")}>Sign in</Link>.
          </p>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Continue
            </button>
          </div>
        </form>
      )}

      {step === 1 && (
        <form
          className="form-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const x: Record<string, string> = {};
            if (!abroad && !f.state) x.state = "Choose the state where you live.";
            if (!abroad && !f.lga) x.lga = "Choose the local government area where you live.";
            if (abroad && f.state && !f.lga && lgas.length) x.lga = "Choose the LGA too, or leave the state empty.";
            if (!f.pledge) x.pledge = "Choose the action you'll take first.";
            setErr(x);
            if (!Object.keys(x).length) setStep(2);
          }}
        >
          <h2 className="join-h">Where you live</h2>
          <div className="form-grid form-grid-2">
            <TextField label="Country you live in" autoComplete="country-name" placeholder="Nigeria" value={f.country} onChange={(e) => up("country", e.target.value)} hint="Leave empty if you live in Nigeria." className="span-2" maxLength={80} />
            <SelectField
              label={abroad ? "Your family's state at home (optional)" : "State"}
              value={f.state}
              onChange={(e) => up("state", e.target.value)}
              options={states.map((s) => ({ value: s.slug, label: s.name }))}
              placeholder="Choose a state"
              error={err.state}
              required={!abroad}
            />
            <SelectField
              label={abroad ? "Your family's LGA (optional)" : "Local government area (LGA)"}
              value={f.lga}
              onChange={(e) => up("lga", e.target.value)}
              options={lgas.map((l) => ({ value: l.slug, label: l.name }))}
              placeholder={!f.state ? "Choose the state first" : lgaState === "loading" ? "Loading…" : "Choose an LGA"}
              disabled={!f.state || lgaState === "loading"}
              error={err.lga ?? (lgaState === "error" ? "The list of LGAs could not be loaded. Check your connection and choose the state again." : undefined)}
              required={!abroad}
            />
            <TextField label="Ward (optional)" value={f.ward} onChange={(e) => up("ward", e.target.value)} error={err.ward} maxLength={120} />
            <SelectField label="Preferred language" value={f.language} onChange={(e) => up("language", e.target.value)} options={locales.map((l) => ({ value: l, label: localeMeta[l].native }))} hint="You can change this any time." />
          </div>
          <fieldset className="plain">
            <legend>
              Which action will you take first?<span className="req" aria-hidden> *</span>
            </legend>
            <div className="pledge-grid">
              {PLEDGES.map((p) => (
                <label key={p.v} className="pledge">
                  <input type="radio" name="pledge" value={p.v} checked={f.pledge === p.v} onChange={() => up("pledge", p.v)} />
                  <span>
                    <strong>{p.label}</strong>
                    <span className="small muted">{p.text}</span>
                  </span>
                </label>
              ))}
            </div>
            {err.pledge && (
              <p className="field-error">
                <AlertCircle size={16} aria-hidden /> {err.pledge}
              </p>
            )}
          </fieldset>
          <p className="small muted">We never ask how you will vote, for your voter&apos;s card (PVC) number or your polling unit.</p>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Continue
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>
              Back
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form
          className="form-panel"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const x: Record<string, string> = {};
            if (!consent.membership) x.membership = "Membership consent is needed to create your account.";
            if (!consent.adult) x.adult = "Members must be 18 or over.";
            if (!consent.terms) x.terms = "Please accept the Terms of Service and Privacy Policy.";
            setErr(x);
            setFormErr("");
            if (Object.keys(x).length) return;
            const payload: RegisterPayload = {
              first_name: f.firstName.trim(),
              last_name: f.lastName.trim(),
              email: f.email.trim(),
              password: f.password,
              password_confirmation: f.password2,
              phone: f.phone.trim(),
              language: f.language,
              country: f.country.trim() || undefined,
              state: f.state || undefined,
              lga: f.lga || undefined,
              ward: f.ward.trim() || undefined,
              first_action: (f.pledge || undefined) as RegisterPayload["first_action"],
              referral_code: referral || undefined,
              adult_confirmed: consent.adult,
              terms_accepted: consent.terms,
              consents: { membership: consent.membership, sms_whatsapp: consent.updates, ai_calls: consent.ai, photos: consent.photos },
            };
            setBusy(true);
            try {
              const r = await register(payload);
              setDone({ user: r.user, emailSent: r.verificationEmailSent });
            } catch (er) {
              setBusy(false);
              if (er instanceof ApiError && er.status === 422) {
                const fe = er.fieldErrors();
                const mapped: Record<string, string> = {};
                let first: Step = 2;
                for (const [k, v] of Object.entries(fe)) {
                  mapped[FIELD_NAME[k] ?? k] = v;
                  first = Math.min(first, FIELD_STEP[k] ?? 2) as Step;
                }
                setErr(mapped);
                setStep(first);
                if (first === 2) setFormErr(er.message);
              } else setFormErr(errorMessage(er));
            }
          }}
        >
          <h2 className="join-h">Your consent</h2>
          <p className="muted">Each purpose is separate and you can change any of them later in Profile &amp; privacy. Only the first is needed to join (Nigeria Data Protection Act 2023).</p>
          {formErr && (
            <Notice tone="danger" title="We couldn't create your account">
              {formErr}
            </Notice>
          )}
          <div className="consent-list">
            <CheckField label={<><strong>Membership (required).</strong> TBH One may store my name, email, phone, state and LGA to run my membership and dashboard.</>} checked={consent.membership} onChange={(e) => setConsent({ ...consent, membership: e.target.checked })} error={err.membership} />
            <CheckField label={<><strong>SMS and WhatsApp updates.</strong> Event reminders and campaign updates, at most a few a day.</>} checked={consent.updates} onChange={(e) => setConsent({ ...consent, updates: e.target.checked })} />
            <CheckField label={<><strong>AI calls.</strong> The automated TBH One AI Call Agent may call me with voter information.</>} checked={consent.ai} onChange={(e) => setConsent({ ...consent, ai: e.target.checked })} />
            <CheckField label={<><strong>Photos.</strong> Photos of me at TBH One events may be used in the gallery and on social media.</>} checked={consent.photos} onChange={(e) => setConsent({ ...consent, photos: e.target.checked })} />
            <CheckField label={<><strong>I am 18 or over (required).</strong></>} checked={consent.adult} onChange={(e) => setConsent({ ...consent, adult: e.target.checked })} error={err.adult} />
            <CheckField
              label={
                <>
                  <strong>I accept the</strong> <Link href={href(locale, "/terms")}>Terms of Service</Link> and <Link href={href(locale, "/privacy")}>Privacy Policy</Link> (required).
                </>
              }
              checked={consent.terms}
              onChange={(e) => setConsent({ ...consent, terms: e.target.checked })}
              error={err.terms}
            />
          </div>
          <div className="form-actions">
            <SubmitButton busy={busy}>Join TBH One</SubmitButton>
            <button type="button" className="btn btn-ghost" onClick={() => setStep(1)} disabled={busy}>
              Back
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Welcome({ user, emailSent, pledge, dashboardHref, fundHref }: { user: AccountUser; emailSent: boolean; pledge: string; dashboardHref: string; fundHref: string }) {
  const memberId = memberRef(user.id);
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL(`TBHONE:${memberId}`, { margin: 1, width: 200, color: { dark: "#0f4d02", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [memberId]);
  const pledgeText = PLEDGES.find((p) => p.v === pledge)?.label ?? "Bring One";
  return (
    <div className="join-done" role="status">
      <div>
        <h2>Welcome to TBH One, {user.firstName}.</h2>
        <p className="lead">
          You&apos;re a member. Your first action is <strong>{pledgeText}</strong>: your dashboard shows how to start today.
        </p>
        {emailSent ? (
          <Notice tone="info" title="Confirm your email address">
            <MailCheck size={16} aria-hidden /> We sent a link to <strong>{user.email}</strong>. It is valid for 24 hours.
          </Notice>
        ) : (
          <Notice tone="warn" title="We couldn't send the confirmation email yet">
            Your account is ready. Ask for a new confirmation link from your dashboard in a few minutes.
          </Notice>
        )}
        <div className="form-actions">
          <Link href={dashboardHref} className="btn btn-primary">
            <LayoutDashboard size={18} aria-hidden /> Go to my dashboard
          </Link>
          <Link href={fundHref} className="btn btn-outline">
            <HandCoins size={18} aria-hidden /> Fund a project
          </Link>
        </div>
      </div>
      <figure className="member-card" aria-label="Your member ID card">
        <div className="member-card-top">
          <img src="/brand/tbh-one-logo-180.webp" alt="TBH One" width={90} height={58} />
          <span>Member</span>
        </div>
        <p className="member-card-name">
          {user.firstName} {user.lastName}
        </p>
        <p className="member-card-meta">
          {memberId}
          {user.state ? ` · ${user.state}` : user.country ? ` · ${user.country}` : ""}
        </p>
        {qr ? <img src={qr} alt={`QR code for member ID ${memberId}`} width={140} height={140} className="member-card-qr" /> : <span className="member-card-qr" />}
        {qr && (
          <a href={qr} download={`${memberId}.png`} className="btn btn-sm btn-ghost member-card-dl">
            <Download size={16} aria-hidden /> Download QR
          </a>
        )}
      </figure>
    </div>
  );
}
