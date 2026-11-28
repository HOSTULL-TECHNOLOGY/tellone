"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, Smartphone } from "lucide-react";
import { Tabs } from "@/components/ui/Interactive";
import { SubmitButton, TextField, isEmail } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { afterSignInPath, login, requestOtp, verifyOtp } from "@/lib/auth";
import { ApiError, errorMessage, publicConfig } from "@/lib/api";
import { go } from "@/lib/navigate";

/**
 * SH-1 sign-in. Email + password always; "Phone & code" only while the API reports sms_enabled (GET /config), so the
 * site never offers a sign-in method that cannot work.
 */
export function LoginForm({ recoverHref = "/login/recover" }: { recoverHref?: string }) {
  const [sms, setSms] = useState(false);
  useEffect(() => {
    publicConfig().then((c) => setSms(!!c?.sms_enabled));
  }, []);
  return (
    <div className="auth-card">
      <VerifiedNotice />
      {sms ? (
        <Tabs
          label="Sign-in method"
          tabs={[
            { label: "Email & password", content: <EmailPassword recoverHref={recoverHref} /> },
            { label: "Phone & code", content: <PhoneOtp /> },
          ]}
        />
      ) : (
        <EmailPassword recoverHref={recoverHref} />
      )}
    </div>
  );
}

/** Result of the email confirmation link (the API redirects to /login?verified=1 or ?verified=invalid). */
function VerifiedNotice() {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => setV(new URLSearchParams(window.location.search).get("verified")), []);
  if (v === "1")
    return (
      <Notice tone="ok" title="Email address confirmed">
        Thank you. Sign in to continue.
      </Notice>
    );
  if (v === "invalid")
    return (
      <Notice tone="warn" title="This confirmation link is not valid">
        It may have expired or been used already. Sign in, then ask for a new link from your dashboard.
      </Notice>
    );
  return null;
}

function EmailPassword({ recoverHref }: { recoverHref: string }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [errs, setErrs] = useState<{ email?: string; pw?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const next: typeof errs = {};
        if (!isEmail(email)) next.email = "Enter a valid email address.";
        if (!pw) next.pw = "Enter your password.";
        setErrs(next);
        if (Object.keys(next).length) return;
        setBusy(true);
        try {
          const { user, twoFactorRequired } = await login(email.trim(), pw);
          go(afterSignInPath(user, twoFactorRequired));
        } catch (err) {
          setBusy(false);
          const f = err instanceof ApiError ? err.fieldErrors() : {};
          setErrs({ form: f.email ?? errorMessage(err) });
        }
      }}
    >
      {errs.form && (
        <Notice tone="danger" title="Couldn't sign in">
          {errs.form}
        </Notice>
      )}
      <TextField label="Email address" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errs.email} required />
      <TextField label="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errs.pw} required />
      <div className="form-actions">
        <SubmitButton busy={busy}>
          <KeyRound size={16} aria-hidden /> Sign in
        </SubmitButton>
        <Link href={recoverHref}>Forgot password?</Link>
      </div>
    </form>
  );
}

/** Phone + SMS code (Nigerian mobile numbers that were confirmed on an account). */
export function PhoneOtp() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  const send = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await requestOtp(phone.trim());
      setInfo(r.message);
      setResendIn(r.resendIn);
      setStep("code");
    } catch (e) {
      setErr(e instanceof ApiError ? (e.fieldErrors().phone ?? e.message) : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === "phone")
    return (
      <form
        className="form-grid"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!phone.trim()) return setErr("Enter your Nigerian mobile number, for example 0803 123 4567.");
          void send();
        }}
      >
        <TextField label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} error={err} required hint="Works for a Nigerian number you have confirmed on your account. Standard SMS rates may apply." />
        <SubmitButton busy={busy}>
          <Smartphone size={16} aria-hidden /> Send code
        </SubmitButton>
      </form>
    );
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from the SMS.");
        setBusy(true);
        try {
          const { user, twoFactorRequired } = await verifyOtp(phone.trim(), code);
          go(afterSignInPath(user, twoFactorRequired));
        } catch (er) {
          setBusy(false);
          setErr(er instanceof ApiError ? (er.fieldErrors().code ?? er.message) : errorMessage(er));
        }
      }}
    >
      {info && <p className="small muted">{info}</p>}
      <TextField label={`Code sent to ${phone}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="otp-field" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={err} required />
      <div className="form-actions">
        <SubmitButton busy={busy}>Sign in</SubmitButton>
        <button type="button" className="btn btn-ghost" disabled={resendIn > 0 || busy} onClick={() => void send()}>
          {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
        </button>
        <button type="button" className="linklike" onClick={() => setStep("phone")}>
          Change number
        </button>
      </div>
    </form>
  );
}
