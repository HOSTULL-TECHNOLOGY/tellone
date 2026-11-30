"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { SubmitButton } from "@/components/ui/Form";
import { api, ApiError, errorMessage } from "@/lib/api";

type Valid = { result: "valid"; member_id: string; roles: { role: string; label: string; area: string }[]; checked_at: string };
type Result = Valid | { result: "not_valid"; checked_at: string };

/**
 * Verify page: checks a member ID (as on the member card, e.g. TBH-0000123) against the live register of field
 * leaders. The answer is the role and its area, or "not a TBH One leader". Names are never shown. ?id= pre-fills it.
 */
export function LeaderIdCheck({ reportHref }: { reportHref: string }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ id: string; r: Result } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (id) setValue(id.toUpperCase());
  }, []);

  async function check(e: FormEvent) {
    e.preventDefault();
    const digits = value.trim().toUpperCase().replace(/\s+/g, "").replace(/^TBHONE:/, "").match(/^TBH-?(\d{1,9})$/);
    if (!digits) {
      setError("Enter the member ID from the person's TBH One card, for example TBH-0000123.");
      setResult(null);
      return;
    }
    const id = `TBH-${digits[1].padStart(7, "0")}`;
    setError("");
    setBusy(true);
    try {
      setResult({ id, r: await api<Result>(`/verify/leader/${id}`, { token: null }) });
    } catch (er) {
      setResult(null);
      setError(er instanceof ApiError && er.status === 429 ? "Too many checks from this connection. Please wait a minute and try again." : errorMessage(er));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <form onSubmit={check} noValidate style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <div className="field" style={{ flex: "1 1 240px" }}>
          <label htmlFor="leader-id">Member ID</label>
          <input
            id="leader-id"
            className="input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="TBH-0000123"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={!!error}
            aria-describedby={error ? "leader-id-e" : "leader-id-h"}
          />
          {error ? (
            <p id="leader-id-e" className="field-error">
              {error}
            </p>
          ) : (
            <p id="leader-id-h" className="field-hint">
              Shown on the person&apos;s TBH One member card, under their name. Ask them to show it.
            </p>
          )}
        </div>
        <SubmitButton busy={busy}>Check</SubmitButton>
      </form>
      <div aria-live="polite" style={{ marginTop: 16 }}>
        {result?.r.result === "valid" && (
          <div className="verify-result valid">
            <CheckCircle2 size={24} aria-hidden />
            <div>
              <strong>Valid: {result.r.member_id} is a TBH One leader</strong>
              <ul style={{ margin: "6px 0 0" }}>
                {result.r.roles.map((x) => (
                  <li key={x.role + x.area}>
                    {x.label}, {x.area}
                  </li>
                ))}
              </ul>
              <p className="small" style={{ margin: "6px 0 0" }}>
                Check that the card they show you has this ID. Even a real leader never collects cash or asks you to pay into a personal account, and never asks for your PVC.
              </p>
            </div>
          </div>
        )}
        {result?.r.result === "not_valid" && (
          <div className="verify-result invalid">
            <XCircle size={24} aria-hidden />
            <div>
              <strong>Not a TBH One leader: {result.id}</strong>
              <p style={{ margin: "4px 0 0" }}>
                This ID does not belong to an active TBH One leader. Do not pay or share personal details. <Link href={reportHref}>Report it</Link>.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
