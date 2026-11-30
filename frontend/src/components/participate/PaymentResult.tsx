"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { FormSuccess } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { api, errorMessage } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import { href, type Locale } from "@/lib/i18n";

type Status = {
  reference: string;
  status: "pending" | "received" | "held" | "failed";
  amount_naira: number;
  project: { slug: string | null; title: string | null };
  contribution_reference: string | null;
  hold_reason: string | null;
  paid_at: string | null;
  first_name: string;
};

/**
 * Where Paystack sends the contributor back (?reference=). Asks the API, which confirms the payment with Paystack if
 * its webhook has not arrived yet; keeps asking for about a minute while the payment is still being confirmed.
 */
export function PaymentResult({ locale }: { locale: Locale }) {
  const [s, setS] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("reference") ?? "";
    if (!/^TBHP-[A-Z0-9]{12}$/.test(ref)) return setMissing(true);
    let tries = 0;
    let timer: number | undefined;
    const ask = () =>
      api<Status>(`/payments/${ref}`, { token: null })
        .then((r) => {
          setS(r);
          if (r.status === "pending" && ++tries < 12) timer = window.setTimeout(ask, 5000);
        })
        .catch((e) => (e?.status === 404 ? setMissing(true) : setError(errorMessage(e))));
    ask();
    return () => window.clearTimeout(timer);
  }, []);

  const projectLink = s?.project.slug ? href(locale, `/projects/view?slug=${encodeURIComponent(s.project.slug)}`) : href(locale, "/projects");
  if (missing) return <EmptyState title="Payment not found" text="This payment reference is not known. If money left your account, contact us with your bank or Paystack receipt." action={<Link className="btn btn-primary" href={href(locale, "/contact")}>Contact us</Link>} />;
  if (error) return <Notice tone="danger" title="We could not check your payment">{error} Your payment is safe: please refresh this page in a minute.</Notice>;
  if (!s) return <p className="small muted" aria-busy="true">Checking your payment…</p>;
  if (s.status === "pending")
    return (
      <Notice tone="info" title="Your payment is being confirmed">
        Paystack has not confirmed this payment yet. This page checks again every few seconds. If you closed the payment page without paying, nothing was taken: you can <Link href={projectLink}>try again</Link>.
      </Notice>
    );
  if (s.status === "failed")
    return (
      <Notice tone="danger" title="The payment did not go through">
        No money was taken. You can <Link href={projectLink}>try again</Link>, or use another card or payment method.
      </Notice>
    );
  return (
    <div className="form-panel receipt" role="status">
      <FormSuccess title={s.status === "held" ? `Thank you, ${s.first_name} — your contribution is held for checks` : `Thank you, ${s.first_name} — your contribution is received`}>
        {s.status === "held"
          ? "Contributions from abroad, and large contributions, are checked by the finance team before they count towards a project. They may contact you. If it cannot be accepted, the money is returned to you."
          : "It now counts towards the project. A receipt has been sent to your email, and every naira is reported on the transparency page."}
      </FormSuccess>
      <dl className="facts facts-2">
        <div>
          <dt>Amount</dt>
          <dd>{formatNaira(s.amount_naira)}</dd>
        </div>
        <div>
          <dt>Project</dt>
          <dd>{s.project.title}</dd>
        </div>
        <div>
          <dt>Receipt reference</dt>
          <dd>{s.contribution_reference}</dd>
        </div>
        <div>
          <dt>Payment reference</dt>
          <dd>{s.reference}</dd>
        </div>
        {s.paid_at && (
          <div>
            <dt>Paid</dt>
            <dd>{new Date(s.paid_at).toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })} WAT</dd>
          </div>
        )}
      </dl>
      <div className="form-actions">
        <button type="button" className="btn btn-outline" onClick={() => window.print()}>
          <Printer size={16} aria-hidden /> Print receipt
        </button>
        <Link href={projectLink} className="btn btn-ghost">
          Back to the project
        </Link>
      </div>
    </div>
  );
}
