"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Bot, Search, ShieldAlert } from "lucide-react";
import { CheckField, FormSuccess, SelectField, SubmitButton, TextArea, TextField, isEmail, isNgPhone, simulate } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { readPref, writePref } from "@/lib/prefs";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useLgas } from "@/lib/geo";
import { states } from "@/data/states";

/** Opens the floating AI/WhatsApp support panel directly on the AI chat. */
export function OpenChatButton({ label = "Chat with TBH One AI" }: { label?: string }) {
  return (
    <button type="button" className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("tbh:support", { detail: "ai" }))}>
      <Bot size={18} aria-hidden /> {label}
    </button>
  );
}

type Ticket = { number: string; category: string; subject: string; status: "Open" | "In progress" | "Resolved"; at: string; name: string };
const TKEY = "tbh-tickets";
const readTickets = (): Ticket[] => {
  try {
    const v = JSON.parse(readPref(TKEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export const SUPPORT_CATEGORIES = ["Membership and sign-in", "Project funding and receipts", "Shop order", "Impact Points and rewards", "Leader roles and payments", "Events", "Data and privacy request", "Something else"];

/** Help desk: create a ticket (number stored locally) and look up its status. PROTOTYPE. */
export function SupportDesk() {
  const [f, setF] = useState({ category: "", subject: "", details: "", name: "", contact: "", order: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Ticket | null>(null);
  const [lookup, setLookup] = useState("");
  const [found, setFound] = useState<Ticket | null | "none">(null);
  const up = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  // /support?topic=story comes from the homepage "Share your story" button (People Speak, with consent)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("topic") === "story")
      setF((s) => ({ ...s, category: "Something else", subject: "My TBH One story (for People Speak)", details: s.details || "I'd like to share my story. I consent to TBH One contacting me to agree how it may be published." }));
  }, []);

  return (
    <div className="split">
      <div>
        <h2 className="h-sub">Open a ticket</h2>
        {made ? (
          <div className="form-panel">
            <FormSuccess title={`Ticket ${made.number} created`}>We reply within one working day by SMS or email. Keep this number to check progress.</FormSuccess>
            <button type="button" className="btn btn-ghost" onClick={() => { setMade(null); setF({ category: "", subject: "", details: "", name: "", contact: "", order: "" }); }}>
              Open another ticket
            </button>
          </div>
        ) : (
          <form
            className="form-panel"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const x: Record<string, string> = {};
              if (!f.category) x.category = "Choose what your question is about.";
              if (f.subject.trim().length < 4) x.subject = "Give your ticket a short subject.";
              if (f.details.trim().length < 15) x.details = "Tell us a little more (at least 15 characters).";
              if (!f.name.trim()) x.name = "Enter your name.";
              if (!isEmail(f.contact) && !isNgPhone(f.contact)) x.contact = "Enter an email address or Nigerian mobile number so we can reply.";
              setErr(x);
              if (Object.keys(x).length) return;
              setBusy(true);
              await simulate();
              const t: Ticket = { number: `TKT-${Math.floor(100000 + Math.random() * 900000)}`, category: f.category, subject: f.subject.trim(), status: "Open", at: new Date().toISOString(), name: f.name.trim() };
              writePref(TKEY, JSON.stringify([t, ...readTickets()]));
              setBusy(false);
              setMade(t);
            }}
          >
            <div className="form-grid form-grid-2">
              <SelectField label="What is it about?" options={SUPPORT_CATEGORIES} placeholder="Choose a topic" value={f.category} onChange={(e) => up("category", e.target.value)} error={err.category} required className="span-2" />
              {f.category === "Shop order" && <TextField label="Order number (optional)" placeholder="TBH-26-123456" value={f.order} onChange={(e) => up("order", e.target.value)} className="span-2" />}
              <TextField label="Subject" value={f.subject} onChange={(e) => up("subject", e.target.value)} error={err.subject} required className="span-2" />
              <TextArea label="Details" value={f.details} onChange={(e) => up("details", e.target.value)} error={err.details} required hint="Don't include passwords, card numbers or your voter's card number." />
              <TextField label="Your name" autoComplete="name" value={f.name} onChange={(e) => up("name", e.target.value)} error={err.name} required />
              <TextField label="Email or mobile number" value={f.contact} onChange={(e) => up("contact", e.target.value)} error={err.contact} required />
            </div>
            <div className="form-actions">
              <SubmitButton busy={busy}>Submit ticket</SubmitButton>
            </div>
          </form>
        )}
      </div>
      <div>
        <h2 className="h-sub">Check a ticket</h2>
        <form
          className="form-panel"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const t = readTickets().find((x) => x.number.toUpperCase() === lookup.trim().toUpperCase());
            setFound(t ?? "none");
          }}
        >
          <TextField label="Ticket number" placeholder="TKT-123456" value={lookup} onChange={(e) => setLookup(e.target.value)} />
          <div className="form-actions">
            <button type="submit" className="btn btn-outline">
              <Search size={16} aria-hidden /> Check status
            </button>
          </div>
          <div aria-live="polite">
            {found === "none" && (
              <p className="field-error">
                <AlertCircle size={16} aria-hidden /> We couldn&apos;t find that ticket in this browser. Check the number, or contact support.
              </p>
            )}
            {found && found !== "none" && (
              <dl className="facts">
                <div><dt>Ticket</dt><dd>{found.number}</dd></div>
                <div><dt>Status</dt><dd><span className="badge badge-info">{found.status}</span></dd></div>
                <div><dt>Topic</dt><dd>{found.category}</dd></div>
                <div><dt>Subject</dt><dd>{found.subject}</dd></div>
                <div><dt>Opened</dt><dd>{new Date(found.at).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })} WAT</dd></div>
              </dl>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

// Same values as the API (GET /reports/categories), so a report can be sent even if that list cannot be loaded.
const FALLBACK_CATEGORIES = [
  { value: "immediate_danger", label: "Someone is in danger now" },
  { value: "sexual_abuse", label: "Sexual harassment or abuse" },
  { value: "child_safety", label: "A child is at risk" },
  { value: "threat_violence", label: "Threats or violence" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "misconduct", label: "Misconduct by a leader, staff member or volunteer" },
  { value: "fraud_money", label: "Money, bribery or fraud" },
  { value: "data_privacy", label: "Misuse of personal data" },
  { value: "other", label: "Something else" },
];
const LEAD_ONLY = ["sexual_abuse", "child_safety"];

/**
 * Report a Concern (SH-10, SG-1/SG-2): POST /reports. Anyone can report, signed in or not, named or anonymous. The
 * server sets the urgency from the category ("someone is in danger now" is always critical) and alerts the
 * Safeguarding Lead. Anonymous reports store no contact details at all.
 */
export function ReportForm() {
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [f, setF] = useState({ category: "", state: "", lga: "", occurred: "", description: "", people: "", name: "", email: "", phone: "", website: "" });
  const [danger, setDanger] = useState(false);
  const [anon, setAnon] = useState(false);
  const [contactOk, setContactOk] = useState(true);
  const [goodFaith, setGoodFaith] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ reference: string; message: string } | null>(null);
  const { status: lgaStatus, options: lgaOptions } = useLgas(f.state);
  const up = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    api<{ categories: { value: string; label: string }[] }>("/reports/categories", { token: null })
      .then((r) => {
        if (r.categories.length) setCategories(r.categories);
      })
      .catch(() => undefined);
  }, []);

  if (done)
    return (
      <div className="form-panel" role="status">
        <FormSuccess title={`Report received: reference ${done.reference}`}>
          {done.message}{" "}
          {anon ? "You reported anonymously, so we cannot contact you. Keep this reference if you want to add information later." : contactOk ? "The safeguarding team may contact you using the details you gave." : "You asked us not to contact you."}
        </FormSuccess>
      </div>
    );

  return (
    <form
      className="form-panel"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const x: Record<string, string> = {};
        if (!f.category) x.category = "Choose the kind of concern.";
        if (f.description.trim().length < 20) x.description = "Describe what happened in a few sentences (at least 20 characters).";
        if (!anon && f.email && !isEmail(f.email)) x.reporter_email = "Enter a valid email address, or leave it empty.";
        if (!goodFaith) x.goodFaith = "Please confirm before sending.";
        setErr(x);
        if (Object.keys(x).length) return;
        setBusy(true);
        try {
          const r = await api<{ reference: string; message: string }>("/reports", {
            method: "POST",
            body: {
              category: f.category,
              immediate_danger: danger || f.category === "immediate_danger",
              description: f.description.trim(),
              state: f.state || undefined,
              lga: f.lga || undefined,
              occurred_on: f.occurred || undefined,
              people_involved: f.people.trim() || undefined,
              anonymous: anon,
              reporter_name: anon ? undefined : f.name.trim() || undefined,
              reporter_email: anon ? undefined : f.email.trim() || undefined,
              reporter_phone: anon ? undefined : f.phone.trim() || undefined,
              contact_ok: !anon && contactOk,
              website: f.website, // hidden field: real people leave it empty
            },
            // An anonymous report is sent without the sign-in token, so it is not linked to an account.
            ...(anon ? { token: null } : {}),
          });
          setDone(r);
        } catch (er) {
          setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Notice tone="danger" title="If someone is in immediate danger">
        Call the police or emergency services first (112 from any phone in Nigeria, or 767 in Lagos), then report here.
      </Notice>
      {err.form && (
        <Notice tone="danger" title="Your report was not sent">
          {err.form} If anyone is in danger, call 112 now.
        </Notice>
      )}
      <SelectField label="What kind of concern is it?" options={categories} placeholder="Choose one" value={f.category} onChange={(e) => up("category", e.target.value)} error={err.category} required />
      {LEAD_ONLY.includes(f.category) && (
        <Notice tone="info" title="Handled by the national lead only">
          These reports go straight to the National Safeguarding Lead. State and ward teams never see them.
        </Notice>
      )}
      <CheckField label={<><strong>Someone is in danger right now.</strong> We treat it as critical and respond within 1 hour.</>} checked={danger} onChange={(e) => setDanger(e.target.checked)} />
      <div className="form-grid form-grid-2">
        <SelectField label="State (optional)" value={f.state} onChange={(e) => setF((s) => ({ ...s, state: e.target.value, lga: "" }))} options={states.map((s) => ({ value: s.slug, label: s.name }))} placeholder="Choose a state" />
        <SelectField label="LGA (optional)" value={f.lga} onChange={(e) => up("lga", e.target.value)} options={lgaOptions} placeholder={!f.state ? "Choose the state first" : lgaStatus === "loading" ? "Loading…" : "Choose an LGA"} disabled={!f.state || lgaStatus === "loading"} />
        <TextField label="When did it happen? (optional)" type="date" max={today} value={f.occurred} onChange={(e) => up("occurred", e.target.value)} error={err.occurred_on} />
        <TextField label="People involved (optional)" value={f.people} onChange={(e) => up("people", e.target.value)} hint="Names or TBH One accounts, if you know them." error={err.people_involved} maxLength={1000} />
        <TextArea label="What happened?" value={f.description} onChange={(e) => up("description", e.target.value)} error={err.description} required className="span-2" maxLength={5000} hint="You don't need proof to report. Please don't include anyone's voter's card (PVC) number." />
      </div>
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>
          Leave this empty
          <input type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => up("website", e.target.value)} />
        </label>
      </div>
      <CheckField label="Report anonymously (we won't ask who you are, and nothing links the report to you)" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
      {!anon && (
        <>
          <div className="form-grid form-grid-2">
            <TextField label="Your name (optional)" autoComplete="name" value={f.name} onChange={(e) => up("name", e.target.value)} error={err.reporter_name} maxLength={120} />
            <TextField label="Email (optional)" type="email" autoComplete="email" value={f.email} onChange={(e) => up("email", e.target.value)} error={err.reporter_email} />
            <TextField label="Phone (optional)" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => up("phone", e.target.value)} error={err.reporter_phone} hint="Only the safeguarding team sees your details." />
          </div>
          <CheckField label="The safeguarding team may contact me about this report." checked={contactOk} onChange={(e) => setContactOk(e.target.checked)} />
        </>
      )}
      <CheckField label="I understand false reports can harm people, and this report is made in good faith." checked={goodFaith} onChange={(e) => setGoodFaith(e.target.checked)} error={err.goodFaith} />
      <div className="form-actions">
        <SubmitButton busy={busy}>
          <ShieldAlert size={16} aria-hidden /> Send report
        </SubmitButton>
      </div>
    </form>
  );
}
