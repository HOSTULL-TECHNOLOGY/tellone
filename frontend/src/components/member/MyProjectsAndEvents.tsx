"use client";

import "@/styles/participate.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Kpis, Panel, type Tone } from "@/components/dashboard/kit";
import { EmptyState, Notice } from "@/components/ui/Page";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EventRows } from "@/components/content/LiveContent";
import { api, errorMessage } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import type { AccountUser } from "@/lib/auth";
import type { EventItem } from "@/lib/content";

/* --------------------------------------------------------------------------------------- My funded projects (MB-9) */

type Row = {
  reference: string;
  amount_naira: number;
  method: string;
  received_on: string;
  status: "received" | "held" | "cleared" | "rejected";
  hold_reason: string | null;
  project: { slug: string | null; title: string; status: string; target_naira: number; raised_naira: number } | null;
};
type Data = { contributions: Row[]; summary: { total_naira: number; projects: number; held_naira: number }; email_verified: boolean };

const STATUS: Record<Row["status"], { label: string; tone: Tone }> = {
  received: { label: "Counted", tone: "ok" },
  cleared: { label: "Counted (checked)", tone: "ok" },
  held: { label: "Held for checks", tone: "warn" },
  rejected: { label: "Returned", tone: "danger" },
};
const METHOD: Record<string, string> = { card: "Card", transfer: "Bank transfer", ussd: "USSD", cash: "Cash", cheque: "Cheque" };
const day = (d: string) => new Date(`${d}T12:00:00+01:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

export function MyFundedProjects() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Data>("/me/contributions")
      .then(setData)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  if (error) return <Notice tone="danger" title="Your contributions could not be loaded">{error}</Notice>;
  if (!data) return <p className="small muted" aria-busy="true">Loading…</p>;
  return (
    <>
      <Kpis
        items={[
          { label: "You have given", value: formatNaira(data.summary.total_naira), sub: "Counted towards projects" },
          { label: "Projects", value: data.summary.projects },
          ...(data.summary.held_naira ? [{ label: "Held for checks", value: formatNaira(data.summary.held_naira), tone: "warn" as const }] : []),
        ]}
      />
      {!data.email_verified && (
        <Notice tone="info" title="Confirm your email to see everything">
          Contributions recorded by the finance team under your email address appear here once you confirm that address (from Today, or Profile &amp; privacy). Online payments made while signed in always appear.
        </Notice>
      )}
      <Panel title="My contributions">
        {data.contributions.length ? (
          <ul className="rows">
            {data.contributions.map((c) => {
              const p = c.project;
              const pct = p && p.target_naira ? Math.min(100, (p.raised_naira / p.target_naira) * 100) : 0;
              return (
                <li key={c.reference} style={{ alignItems: "flex-start" }}>
                  <span className="row-main" style={{ display: "grid", gap: 4, width: "100%" }}>
                    <strong>
                      {formatNaira(c.amount_naira)} · {p?.slug ? <Link href={`/projects/view?slug=${encodeURIComponent(p.slug)}`}>{p.title}</Link> : (p?.title ?? "Project")}
                    </strong>
                    <span className="small muted">
                      {METHOD[c.method] ?? c.method} · {day(c.received_on)} · Receipt {c.reference}
                    </span>
                    {p && (
                      <>
                        <ProgressBar value={pct} label={`${Math.round(pct)}% funded`} />
                        <span className="small muted">
                          {formatNaira(p.raised_naira)} raised of {formatNaira(p.target_naira)}
                        </span>
                      </>
                    )}
                    {c.status === "held" && <span className="small">Contributions from abroad and large amounts are checked before they count. The finance team may contact you.</span>}
                    {c.status === "rejected" && <span className="small">This contribution could not be accepted and is returned to you.</span>}
                  </span>
                  <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title="No contributions yet"
            text="Choose a published project and fund it. Every contribution you make appears here with its receipt and the project's progress."
            action={
              <Link className="btn btn-primary" href="/projects">
                See projects
              </Link>
            }
          />
        )}
        <p className="small muted">Every naira received is reported on the transparency page. How each project&apos;s money is spent appears on its page as it is delivered.</p>
      </Panel>
    </>
  );
}

/* --------------------------------------------------------------------------------------------- Events near me */

export function EventsNearMe({ user }: { user: AccountUser }) {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ events: EventItem[] }>("/events?limit=200", { token: null })
      .then((r) => setEvents(r.events))
      .catch((e) => setError(errorMessage(e)));
  }, []);
  if (error) return <Notice tone="danger" title="Events could not be loaded">{error}</Notice>;
  if (!events) return <p className="small muted" aria-busy="true">Loading…</p>;
  const mine = user.stateSlug ? events.filter((e) => e.state_slug === user.stateSlug) : [];
  const everywhere = events.filter((e) => !e.state_slug);
  return (
    <>
      <Panel title={user.state ? `In ${user.state}` : "Near you"}>
        {mine.length ? (
          <EventRows locale="en" list={mine} />
        ) : (
          <EmptyState title={user.state ? `No upcoming events in ${user.state} yet` : "Add your state to see events near you"} text={user.state ? "Events in your state appear here as soon as the TBH One team publishes them." : "Your home state is set in Profile & privacy."} />
        )}
      </Panel>
      <Panel title="Online and nationwide">
        {everywhere.length ? <EventRows locale="en" list={everywhere} /> : <p className="muted">No online or nationwide events are listed right now.</p>}
        <p className="small muted">
          All times are Nigerian time (WAT). <Link href="/events">See all events</Link>
        </p>
      </Panel>
    </>
  );
}
