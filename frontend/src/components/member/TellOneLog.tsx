"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Phone } from "lucide-react";
import { Grid, Kpis, Panel } from "@/components/dashboard/kit";
import { SelectField, SubmitButton, TextField } from "@/components/ui/Form";
import { EmptyState, Notice } from "@/components/ui/Page";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError, errorMessage } from "@/lib/api";

type Opt = { value: string; label: string };
type Entry = { id: number; relationship: string; relationship_label: string; channel: string; channel_label: string; conversations: number; talked_on: string };
type Summary = { total: number; this_week: number; entries: number };
type Data = { entries: Entry[]; summary: Summary; relationships: Opt[]; channels: Opt[]; max_per_entry: number };

/** Today in Nigeria as YYYY-MM-DD (the date field's default and upper limit). */
const todayWat = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const daysAgoWat = (n: number) => new Date(Date.now() + 3600_000 - n * 86_400_000).toISOString().slice(0, 10);
const dayLabel = (d: string) => new Date(`${d}T12:00:00+01:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

/**
 * Tell One log (MB-10): the member records conversations with relatives and friends. Only the count, the relationship
 * and how; never names, numbers or anyone's voting intention. Saved to the member's account (and in their data export).
 */
export function TellOneLog() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [relationship, setRelationship] = useState("");
  const [channel, setChannel] = useState("phone");
  const [count, setCount] = useState("1");
  const [day, setDay] = useState(todayWat());
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Data>("/me/tell-one")
      .then(setData)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(count);
    const x: Record<string, string> = {};
    if (!relationship) x.relationship = "Choose who you talked to.";
    if (!Number.isInteger(n) || n < 1 || n > (data?.max_per_entry ?? 50)) x.conversations = `Enter a number from 1 to ${data?.max_per_entry ?? 50}.`;
    if (!day || day > todayWat()) x.talked_on = "Choose today or an earlier day.";
    setErr(x);
    if (Object.keys(x).length) return;
    setBusy(true);
    try {
      await api("/me/tell-one", { method: "POST", body: { relationship, channel, conversations: n, talked_on: day } });
      toast(n === 1 ? "Conversation logged" : `${n} conversations logged`);
      setCount("1");
      load();
    } catch (er) {
      setErr(er instanceof ApiError && er.status === 422 ? er.fieldErrors() : { form: errorMessage(er) });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    try {
      await api(`/me/tell-one/${id}`, { method: "DELETE" });
      toast("Entry removed");
      load();
    } catch (er) {
      toast(errorMessage(er));
    }
  }

  if (error) return <Notice tone="danger" title="Your Tell One log could not be loaded">{error}</Notice>;
  if (!data) return <p className="small muted" aria-busy="true">Loading…</p>;
  return (
    <>
      <Kpis
        items={[
          { label: "Conversations logged", value: data.summary.total.toLocaleString("en-NG") },
          { label: "This week", value: data.summary.this_week.toLocaleString("en-NG") },
        ]}
      />
      <Grid>
        <Panel title="Log a Tell One conversation">
          <Notice tone="info" title="What we record">
            Only how many conversations, who you spoke to (for example &ldquo;Parent&rdquo;) and how. Never names, phone numbers or how anyone intends to vote.
          </Notice>
          <form className="form-grid" noValidate onSubmit={submit}>
            {err.form && <Notice tone="danger" title="Not saved">{err.form}</Notice>}
            <SelectField label="Who did you talk to?" value={relationship} onChange={(e) => setRelationship(e.target.value)} options={data.relationships} placeholder="Choose" error={err.relationship} required />
            <div className="form-grid form-grid-2">
              <SelectField label="How?" value={channel} onChange={(e) => setChannel(e.target.value)} options={data.channels} error={err.channel} />
              <TextField label="How many conversations?" type="number" inputMode="numeric" min={1} max={data.max_per_entry} value={count} onChange={(e) => setCount(e.target.value)} error={err.conversations} />
            </div>
            <TextField label="When?" type="date" value={day} min={daysAgoWat(30)} max={todayWat()} onChange={(e) => setDay(e.target.value)} error={err.talked_on} hint="Today, or any day in the last 30 days." />
            <SubmitButton busy={busy}>
              <Phone size={16} aria-hidden /> Log it
            </SubmitButton>
          </form>
        </Panel>
        <Panel title="Your Tell One log">
          {data.entries.length ? (
            <ul className="rows">
              {data.entries.map((l) => (
                <li key={l.id}>
                  <span className="row-main">
                    <strong>
                      {l.conversations} × {l.relationship_label}
                    </strong>
                    <span className="small muted">
                      {l.channel_label} · {dayLabel(l.talked_on)}
                    </span>
                  </span>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => remove(l.id)} aria-label={`Remove ${l.conversations} × ${l.relationship_label}, ${dayLabel(l.talked_on)}`}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No conversations logged yet" text="Call one relative at home today, then log it here. Every conversation counts." />
          )}
          <p className="small muted">Your log is part of your data download, and it is deleted with your account.</p>
        </Panel>
      </Grid>
    </>
  );
}
