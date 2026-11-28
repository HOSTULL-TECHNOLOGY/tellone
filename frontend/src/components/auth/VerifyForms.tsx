"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Page";
import { readSession, currentUser, sendTwoFactor, signOut, verifyTwoFactor } from "@/lib/auth";
import { ApiError, errorMessage, publicConfig } from "@/lib/api";
import { go } from "@/lib/navigate";
import { PhoneOtp } from "./LoginForm";

/** /login/verify: sign in with a code sent by SMS. Shown only while SMS sign-in is switched on. */
export function CodeVerifyForm({ loginHref = "/login" }: { loginHref?: string }) {
  const [sms, setSms] = useState<boolean | null>(null);
  useEffect(() => {
    publicConfig().then((c) => setSms(!!c?.sms_enabled));
  }, []);
  if (sms === null) return null;
  if (!sms)
    return (
      <div className="auth-card form-grid">
        <Notice tone="info" title="Sign-in by SMS code is not available yet">
          Please sign in with your email address and password.
        </Notice>
        <Link className="btn btn-primary" href={loginHref}>
          Go to sign in
        </Link>
      </div>
    );
  return (
    <div className="auth-card">
      <PhoneOtp />
    </div>
  );
}

function nextAfterTwoFactor(): string {
  const n = new URLSearchParams(window.location.search).get("next");
  if (n && n.startsWith("/") && !n.startsWith("//")) return n;
  const s = readSession();
  return s ? `/dashboard/${s.activeRole}` : "/dashboard";
}

/**
 * Second step for roles above Member (PRD SH-2): a 6-digit code emailed to the member. The first code is sent when the
 * form opens; "Send a new code" is limited by the server (once a minute, five an hour).
 */
export function TwoFactorForm({ onDone, loginHref = "/login" }: { onDone?: () => void; loginHref?: string }) {
  const [who, setWho] = useState<{ name: string; email: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const sentOnce = useRef(false);

  const send = async () => {
    setSending(true);
    setErr("");
    try {
      setInfo(await sendTwoFactor());
    } catch (e) {
      // 422 = this account needs no second step (it was removed, or the session already passed it)
      if (e instanceof ApiError && e.status === 422) return finish();
      setErr(errorMessage(e));
    } finally {
      setSending(false);
    }
  };
  const finish = () => (onDone ? onDone() : go(nextAfterTwoFactor()));

  useEffect(() => {
    const u = currentUser();
    setWho(u ? { name: `${u.firstName} ${u.lastName}`, email: u.email } : null);
    setReady(true);
    if (u && !sentOnce.current) {
      sentOnce.current = true;
      void send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ready) return null;
  if (!who)
    return (
      <div className="auth-card form-grid">
        <p>Sign in first. The second step comes after your password.</p>
        <Link className="btn btn-primary" href={loginHref}>
          Go to sign in
        </Link>
      </div>
    );

  return (
    <form
      className="auth-card form-grid"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from the email.");
        setBusy(true);
        try {
          await verifyTwoFactor(code);
          finish();
        } catch (er) {
          setBusy(false);
          setErr(er instanceof ApiError ? (er.fieldErrors().code ?? er.message) : errorMessage(er));
        }
      }}
    >
      <p>
        Signed in as <strong>{who.name}</strong>. Leader and staff tools need a second step: enter the 6-digit code we email to <strong>{who.email}</strong>. It expires in 10 minutes.
      </p>
      {info && !err && <p className="small muted" role="status">{info}</p>}
      <TextField label="Code from the email" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="otp-field" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={err} required />
      <div className="form-actions">
        <SubmitButton busy={busy}>Verify</SubmitButton>
        <button type="button" className="btn btn-ghost" disabled={sending} onClick={() => void send()}>
          Send a new code
        </button>
        <button
          type="button"
          className="linklike"
          onClick={async () => {
            await signOut();
            go(loginHref);
          }}
        >
          Sign out
        </button>
      </div>
    </form>
  );
}
