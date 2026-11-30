"use client";

import "@/styles/participate.css";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, Grid, Kpis, Panel } from "@/components/dashboard/kit";
import { Notice } from "@/components/ui/Page";
import { api, errorMessage } from "@/lib/api";
import { whenText, type EventItem } from "@/lib/content";
import { timeline, timelineSources } from "@/data/timeline";

/**
 * National Command Centre → Countdown & calendar: days to the campaign cut-off and to election day, INEC's timetable,
 * and every event from Content & media (drafts included, marked) on one month calendar. All in Nigerian time (WAT).
 */

/** YYYY-MM-DD of an instant, in Nigeria. */
const watKey = (d: Date) => new Date(d.getTime() + 3600_000).toISOString().slice(0, 10);
const CUTOFF = "2027-01-14T23:59:00+01:00";
const ELECTION = "2027-01-16T00:00:00+01:00";

function useNow(ms = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

function left(target: string, now: number) {
  const ms = Date.parse(target) - now;
  if (ms <= 0) return { value: "Passed", sub: "" };
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  return { value: `${days.toLocaleString("en-NG")} days`, sub: `and ${hours} hour${hours === 1 ? "" : "s"}` };
}

type Item = { key: string; day: string; label: string; kind: "event" | "inec"; status?: EventItem["status"]; href?: string; when?: string };

export function NationalCalendar() {
  const now = useNow();
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState("");
  const [cutoff, setCutoff] = useState(CUTOFF);
  const [month, setMonth] = useState(() => watKey(new Date()).slice(0, 7));
  useEffect(() => {
    api<{ events: EventItem[] }>("/admin/events")
      .then((r) => setEvents(r.events))
      .catch((e) => setError(errorMessage(e)));
    api<{ campaign?: { cutoff?: string } }>("/config", { token: null })
      .then((c) => c.campaign?.cutoff && setCutoff(c.campaign.cutoff))
      .catch(() => undefined);
  }, []);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = timeline.map((m) => ({ key: `inec-${m.date}-${m.title}`, day: m.date, label: m.title, kind: "inec" as const, when: m.dateLabel }));
    for (const e of events ?? []) {
      out.push({ key: `ev-${e.id}`, day: watKey(new Date(e.starts_at)), label: e.title, kind: "event", status: e.status, href: `/dashboard/national/content?tab=events&id=${e.id}`, when: whenText(e) });
    }
    return out.sort((a, b) => a.day.localeCompare(b.day));
  }, [events]);

  const today = watKey(new Date(now));
  const upcoming = items.filter((i) => i.day >= today).slice(0, 12);
  const toCutoff = left(cutoff, now);
  const toElection = left(ELECTION, now);

  return (
    <>
      <Kpis
        items={[
          { label: "Campaign cut-off (Thu 14 Jan 2027, 11:59 pm)", value: toCutoff.value, sub: toCutoff.sub, tone: "warn" },
          { label: "Election day (Sat 16 Jan 2027)", value: toElection.value, sub: toElection.sub },
          { label: "Events coming up", value: events ? events.filter((e) => e.status === "published" && Date.parse(e.ends_at ?? e.starts_at) >= now).length : "…", sub: "Published, not yet over" },
        ]}
      />
      {error && <Notice tone="danger" title="Events could not be loaded">{error}</Notice>}
      <Grid>
        <MonthCalendar month={month} setMonth={setMonth} items={items} today={today} />
        <Panel title="Coming up">
          {upcoming.length ? (
            <ul className="rows">
              {upcoming.map((i) => (
                <li key={i.key}>
                  <span className="row-main">
                    <strong>{i.href ? <Link href={i.href}>{i.label}</Link> : i.label}</strong>
                    <span className="small muted">{i.when}</span>
                  </span>
                  {i.kind === "inec" ? <Badge tone="info">INEC</Badge> : <Badge tone={i.status === "published" ? "ok" : i.status === "cancelled" ? "danger" : "muted"}>{i.status === "published" ? "Event" : i.status === "cancelled" ? "Cancelled" : "Draft event"}</Badge>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing scheduled.</p>
          )}
          <p className="small muted">
            Add or publish events in <Link href="/dashboard/national/content?tab=events">Content &amp; media</Link>. INEC dates: {timelineSources.length} published sources, listed on the{" "}
            <a href="/election" target="_blank" rel="noopener">
              election page
            </a>
            .
          </p>
        </Panel>
      </Grid>
    </>
  );
}

function MonthCalendar({ month, setMonth, items, today }: { month: string; setMonth: (m: string) => void; items: Item[]; today: string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const label = first.toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const move = (d: number) => {
    const n = new Date(Date.UTC(y, m - 1 + d, 1));
    setMonth(`${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  const byDay = new Map<string, Item[]>();
  for (const i of items) if (i.day.startsWith(month)) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i]);
  return (
    <Panel title="Calendar">
      <div className="month">
        <div className="month-head">
          <button type="button" className="icon-btn" onClick={() => move(-1)} aria-label="Previous month">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <h3 aria-live="polite">{label}</h3>
          <button type="button" className="icon-btn" onClick={() => move(1)} aria-label="Next month">
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <div className="month-grid" role="grid" aria-label={`Calendar for ${label}`}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="month-dow" role="columnheader">
              {d}
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <div key={`b${i}`} className="month-cell is-blank" aria-hidden />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const key = `${month}-${String(i + 1).padStart(2, "0")}`;
            const list = byDay.get(key) ?? [];
            return (
              <div key={key} className={`month-cell${list.length ? " has-ev" : ""}`} role="gridcell" aria-current={key === today ? "date" : undefined} style={key === today ? { outline: "2px solid var(--brand-green)" } : undefined}>
                <span className="month-num">{i + 1}</span>
                {list.map((x) =>
                  x.href ? (
                    <Link key={x.key} href={x.href} className="month-ev" title={x.label} style={x.status !== "published" ? { opacity: 0.6, textDecoration: x.status === "cancelled" ? "line-through" : undefined } : undefined}>
                      {x.label}
                    </Link>
                  ) : (
                    <span key={x.key} className="month-ev" title={x.label} style={{ background: "var(--warn-tint, #fff4d6)", color: "var(--ink)" }}>
                      INEC: {x.label}
                    </span>
                  ),
                )}
              </div>
            );
          })}
        </div>
        <p className="small muted" style={{ marginTop: "var(--s3)" }}>
          Green: TBH One events (faded = draft or in review, struck through = cancelled). Yellow: INEC timetable. Times in Nigerian time (WAT).
        </p>
      </div>
    </Panel>
  );
}

