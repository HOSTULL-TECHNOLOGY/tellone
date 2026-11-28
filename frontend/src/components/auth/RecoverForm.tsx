"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FormSuccess, SubmitButton, TextField, isEmail } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { forgotPassword, resetPassword } from "@/lib/auth";
import { ApiError, errorMessage } from "@/lib/api";

/**
 * /login/recover
 *  - without a token: ask for a reset link by email (the answer is the same whether or not an account exists);
 *  - with ?token=…&email=… (the link in the reset email): choose a new password.
 */
export function RecoverForm({ loginHref = "/login" }: { loginHref?: string }) {
  const [link, setLink] = useState<{ token: string; email: string } | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const token = q.get("token");
    const email = q.get("email");
    if (token && email) setLink({ token, email });
    setReady(true);
  }, []);
  if (!ready) return null;
  return link ? <NewPassword token={link.token} email={link.email} loginHref={loginHref} /> : <RequestLink loginHref={loginHref} />;
}

function RequestLink({ loginHref }: { loginHref: string }) {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  if (done)
    return (
      <div className="auth-card form-grid">
        <FormSuccess title="Check your inbox">{done}</FormSuccess>
        <p className="small muted">No email after a few minutes? Check your spam folder, then try again.</p>
        <Link href={loginHref} className="btn btn-ghost">
          Back to sign in
        </Link>
      </div>
    );
  return (
    <form
      className="auth-card form-grid"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!isEmail(email)) return setErr("Enter the email address on your account.");
        setErr("");
        setBusy(true);
        try {
          setDone(await forgotPassword(email.trim()));
        } catch (er) {
          setErr(er instanceof ApiError ? (er.fieldErrors().email ?? er.message) : errorMessage(er));
        } finally {
          setBusy(false);
        }
      }}
    >
      <TextField label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err} required autoComplete="email" hint="We send a link to reset your password. For security we show the same message whether or not an account exists." />
      <div className="form-actions">
        <SubmitButton busy={busy}>Send reset link</SubmitButton>
        <Link href={loginHref}>Back to sign in</Link>
      </div>
    </form>
  );
}

function NewPassword({ token, email, loginHref }: { token: string; email: string; loginHref: string }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  if (done)
    return (
      <div className="auth-card form-grid">
        <FormSuccess title="Password changed">{done}</FormSuccess>
        <Link className="btn btn-primary" href={loginHref}>
          Sign in
        </Link>
      </div>
    );
  return (
    <form
      className="auth-card form-grid"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const x: Record<string, string> = {};
        if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) x.password = "Use at least 8 characters, with letters and numbers.";
        if (pw2 !== pw) x.password_confirmation = "The two passwords don't match.";
        setErr(x);
        if (Object.keys(x).length) return;
        setBusy(true);
        try {
          setDone(await resetPassword({ token, email, password: pw, password_confirmation: pw2 }));
        } catch (er) {
          setErr(er instanceof ApiError ? { form: er.fieldErrors().token ?? er.message, ...er.fieldErrors() } : { form: errorMessage(er) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        Choose a new password for <strong>{email}</strong>. You will be signed out on every other device.
      </p>
      {err.form && (
        <Notice tone="danger" title="Couldn't change the password">
          {err.form} {err.token && <Link href="/login/recover">Ask for a new link</Link>}
        </Notice>
      )}
      <TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err.password} hint="At least 8 characters, with letters and numbers." required />
      <TextField label="Confirm new password" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={err.password_confirmation} required />
      <SubmitButton busy={busy}>Set new password</SubmitButton>
    </form>
  );
}
