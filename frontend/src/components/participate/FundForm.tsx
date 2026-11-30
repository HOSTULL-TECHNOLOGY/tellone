"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { CheckField, SelectField, SubmitButton, TextField } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { api, ApiError, errorMessage, publicConfig, type PublicConfig } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { formatNaira } from "@/lib/format";
import { href, type Locale } from "@/lib/i18n";
import { COUNTRIES } from "@/data/countries";

const PRESETS = [1000, 2500, 5000, 10000, 25000];
type Payments = NonNullable<PublicConfig["online_payments"]>;

/**
 * Fund a project (MB-9): a named contributor (GR-4) chooses an amount, agrees to share their details with Paystack,
 * and pays on Paystack's own page (card, bank transfer or USSD). TBH One never sees card details. Money from abroad and
 * large amounts are held for checks before they count. Hidden behind "opens soon" until the Paystack key is set.
 */
export function FundForm({ locale, slug, open }: { locale: Locale; slug: string; open: boolean }) {
  const { user } = useSession();
  const [pay, setPay] = useState<Payments | null | undefined>(undefined);
  const [amount, setAmount] = useState<number | null>(5000);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("NG");
  const [own, setOwn] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // A field's message disappears as soon as that field is changed
  const fixed = (k: string) => setErr((e) => (e[k] ? Object.fromEntries(Object.entries(e).filter(([x]) => x !== k)) : e));

  useEffect(() => {
    publicConfig().then((c) => setPay(c?.online_payments?.enabled ? c.online_payments : null));
  }, []);
  useEffect(() => {
    if (!user) return;
    setName((n) => n || `${user.firstName} ${user.lastName}`.trim());
    setEmail((e) => e || user.email || "");
    setPhone((p) => p || user.phone || "");
  }, [user]);

  if (!open)
    return (
      <Notice tone="ok" title="This project is not taking contributions">
        It has reached its target or closed. Follow its delivery updates above, or <Link href={href(locale, "/projects")}>choose another open project</Link>.
      </Notice>
    );
  if (pay === undefined) return <p className="small muted" aria-busy="true">Loading…</p>;
  if (pay === null)
    return (
      <Notice tone="info" title="Online contributions open soon">
        Card, bank transfer and USSD payments through Paystack, a licensed Nigerian payment provider, are being set up. Every contribution will be recorded against a named contributor and shown in this project&apos;s progress.
      </Notice>
    );

  const value = custom ? Number(custom.replace(/\D/g, "")) : (amount ?? 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = pay as Payments;
    const x: Record<string, string> = {};
    if (!value || value < p.min_naira) x.amount_naira = `The smallest contribution is ${formatNaira(p.min_naira)}.`;
    else if (value > p.max_naira) x.amount_naira = `The largest single payment is ${formatNaira(p.max_naira)}. For more, contact the finance team.`;
    if (!/\S+\s+\S+/.test(name.trim())) x.contributor_name = "Give your full name (first and last name).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) x.contributor_email = "Enter your email address: your receipt is sent there.";
    if (phone.replace(/\D/g, "").length < 7) x.contributor_phone = "Enter your phone number.";
    if (!own) x.own_money = "Please confirm that this is your own money.";
    if (!consent) x.consent_paystack = "Your details must be shared with Paystack to take the payment.";
    setErr(x);
    if (Object.keys(x).length) return;
    setBusy(true);
    try {
      const r = await api<{ authorization_url: string }>(`/projects/${encodeURIComponent(slug)}/pay`, {
        method: "POST",
        body: { amount_naira: value, contributor_name: name.trim(), contributor_email: email.trim(), contributor_phone: phone.trim(), country, own_money: own, consent_paystack: consent },
      });
      window.location.href = r.authorization_url; // Paystack's secure payment page
    } catch (er) {
      setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
      setBusy(false);
    }
  }

  return (
    <form className="form-panel form-grid" noValidate onSubmit={submit}>
      {pay.mode === "test" && (
        <Notice tone="warn" title="Test mode">
          Payments are in Paystack test mode: no real money moves. Use Paystack&apos;s test cards.
        </Notice>
      )}
      {err.form && <Notice tone="danger" title="The payment was not started">{err.form}</Notice>}
      <fieldset className="field">
        <legend>Amount</legend>
        <div className="cat-filter" role="group" aria-label="Choose an amount">
          {PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              className="btn btn-sm btn-ghost"
              aria-pressed={!custom && amount === n}
              onClick={() => {
                setAmount(n);
                setCustom("");
                fixed("amount_naira");
              }}
            >
              {formatNaira(n)}
            </button>
          ))}
        </div>
        <TextField label="Or another amount (₦)" inputMode="numeric" value={custom} onChange={(e) => {
            setCustom(e.target.value.replace(/[^\d]/g, ""));
            fixed("amount_naira");
          }} error={err.amount_naira} placeholder="e.g. 7500" />
      </fieldset>
      <TextField label="Your full name" value={name} onChange={(e) => (setName(e.target.value), fixed("contributor_name"))} error={err.contributor_name} required autoComplete="name" hint="Every contribution is recorded against a named person, as the law requires." />
      <div className="form-grid form-grid-2">
        <TextField label="Email (for your receipt)" type="email" value={email} onChange={(e) => (setEmail(e.target.value), fixed("contributor_email"))} error={err.contributor_email} required autoComplete="email" />
        <TextField label="Phone" type="tel" value={phone} onChange={(e) => (setPhone(e.target.value), fixed("contributor_phone"))} error={err.contributor_phone} required autoComplete="tel" />
      </div>
      <SelectField label="Where do you live?" value={country} onChange={(e) => (setCountry(e.target.value), fixed("country"))} options={COUNTRIES} error={err.country} hint="Money from outside Nigeria, and large amounts, are held for checks before they count." />
      <CheckField label="This is my own money, and I am 18 or older." checked={own} onChange={(e) => (setOwn(e.target.checked), fixed("own_money"))} error={err.own_money} />
      <CheckField
        label={
          <>
            I agree that TBH One shares my name, email, phone and the amount with <strong>Paystack</strong>, the licensed payment provider that takes the payment. TBH One never sees my card details. <Link href={href(locale, "/privacy")}>Privacy Policy</Link>
          </>
        }
        checked={consent}
        onChange={(e) => (setConsent(e.target.checked), fixed("consent_paystack"))}
        error={err.consent_paystack}
      />
      <SubmitButton busy={busy}>
        <Lock size={16} aria-hidden /> Pay {value ? formatNaira(value) : ""} securely with Paystack
      </SubmitButton>
      <p className="small muted">You will pay on Paystack&apos;s page by card, bank transfer or USSD, then come back here for your receipt. TBH One will never ask you to pay into a personal account.</p>
    </form>
  );
}
