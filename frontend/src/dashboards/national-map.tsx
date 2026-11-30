"use client";

import "@/styles/home.css";
import { useEffect, useMemo, useState } from "react";
import { Grid, Kpis, Panel } from "@/components/dashboard/kit";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState, Notice } from "@/components/ui/Page";
import { api, errorMessage } from "@/lib/api";
import { nigeriaMapPaths, nigeriaMapViewBox } from "@/data/nigeria-map";
import { download, csv, watTime } from "./common";

type Row = { slug: string; name: string; zone: string; members: number; new_this_week: number; leaders: number; projects: number; upcoming_events: number };
type Data = { states: Row[]; abroad: { country: string; members: number }[]; totals: { members: number; in_nigeria: number; abroad: number; new_this_week: number; leaders: number }; updated_at: string };
type Metric = "members" | "new_this_week" | "leaders" | "projects" | "upcoming_events";

const METRICS: { key: Metric; label: string }[] = [
  { key: "members", label: "Members" },
  { key: "new_this_week", label: "New this week" },
  { key: "leaders", label: "Field leaders" },
  { key: "projects", label: "Public projects" },
  { key: "upcoming_events", label: "Upcoming events" },
];
const SHADES = ["#eef3ea", "#cfe8c3", "#a3de8b", "#5fae45", "#157103", "#0f4d02"];
const fmt = (n: number) => n.toLocaleString("en-NG");

/** Shade 0 for none, then five equal steps up to the busiest state. */
const shade = (v: number, max: number) => (v <= 0 || max <= 0 ? SHADES[0] : SHADES[Math.min(5, Math.ceil((v / max) * 5))]);

/**
 * National Command Centre → National map: members, new members, field leaders, projects and events per state, from the
 * live records (exact figures, National team only). Click a state or pick a figure to shade the map by.
 */
export function NationalMap() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [metric, setMetric] = useState<Metric>("members");
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    api<Data>("/admin/stats/states")
      .then(setData)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  const max = useMemo(() => Math.max(0, ...(data?.states.map((s) => s[metric]) ?? [0])), [data, metric]);
  if (error) return <Notice tone="danger" title="The map could not be loaded">{error}</Notice>;
  if (!data) return <p className="small muted" aria-busy="true">Loading…</p>;
  const st = sel ? data.states.find((s) => s.slug === sel) : undefined;
  const label = METRICS.find((m) => m.key === metric)!.label;

  return (
    <>
      <Kpis
        items={[
          { label: "Members", value: fmt(data.totals.members) },
          { label: "In Nigeria (home state given)", value: fmt(data.totals.in_nigeria) },
          { label: "Abroad", value: fmt(data.totals.abroad) },
          { label: "New this week", value: fmt(data.totals.new_this_week) },
          { label: "Field leaders", value: fmt(data.totals.leaders), sub: "Street, ward and state" },
        ]}
      />
      <Grid>
        <Panel
          title={`${label} by state`}
          action={
            <select aria-label="Shade the map by" className="input" value={metric} onChange={(e) => setMetric(e.target.value as Metric)} style={{ width: "auto" }}>
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          }
        >
          <svg viewBox={nigeriaMapViewBox} role="group" aria-label={`Map of Nigeria shaded by ${label.toLowerCase()}`} className="reach-svg">
            {data.states.map((s) => {
              const d = nigeriaMapPaths[s.slug];
              if (!d) return null;
              return (
                <path
                  key={s.slug}
                  d={d}
                  className={`reach-state${sel === s.slug ? " is-on" : ""}`}
                  style={{ ["--fill" as string]: shade(s[metric], max) }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${s.name}: ${fmt(s[metric])} ${label.toLowerCase()}`}
                  aria-pressed={sel === s.slug}
                  onClick={() => setSel(s.slug)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSel(s.slug);
                    }
                  }}
                >
                  <title>{`${s.name}: ${fmt(s[metric])}`}</title>
                </path>
              );
            })}
          </svg>
          <div className="reach-legend" aria-hidden>
            <span>None</span>
            {SHADES.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
            <span>Most ({fmt(max)})</span>
          </div>
          <p className="small muted">Counted from the live records, {watTime(data.updated_at)}. Members by the home state they gave when joining.</p>
        </Panel>
        <Panel title={st ? (st.slug === "fct" ? "Federal Capital Territory" : `${st.name} State`) : "Select a state"}>
          {st ? (
            <dl className="reach-figs">
              <div>
                <dt>Members</dt>
                <dd>{fmt(st.members)}</dd>
              </div>
              <div>
                <dt>New this week</dt>
                <dd>{fmt(st.new_this_week)}</dd>
              </div>
              <div>
                <dt>Field leaders</dt>
                <dd>{fmt(st.leaders)}</dd>
              </div>
              <div>
                <dt>Public projects</dt>
                <dd>{fmt(st.projects)}</dd>
              </div>
              <div>
                <dt>Upcoming events</dt>
                <dd>{fmt(st.upcoming_events)}</dd>
              </div>
              <div>
                <dt>Zone</dt>
                <dd className="reach-small">{st.zone}</dd>
              </div>
            </dl>
          ) : (
            <p className="muted">Click a state on the map to see its figures, or use the table below.</p>
          )}
          {data.abroad.length > 0 && (
            <>
              <h3 style={{ marginTop: "var(--s5)" }}>Members abroad</h3>
              <ul className="rows">
                {data.abroad.map((a) => (
                  <li key={a.country}>
                    <span className="row-main">{a.country}</span>
                    <strong>{fmt(a.members)}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </Grid>
      <Panel
        title="All states"
        action={
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() =>
              download(
                `tbh-one-states-${data.updated_at.slice(0, 10)}.csv`,
                csv([["State", "Zone", "Members", "New this week", "Field leaders", "Public projects", "Upcoming events"], ...data.states.map((s) => [s.name, s.zone, s.members, s.new_this_week, s.leaders, s.projects, s.upcoming_events])]),
                "text/csv",
              )
            }
          >
            Download CSV
          </button>
        }
      >
        {data.totals.members === 0 ? (
          <EmptyState title="No members yet" />
        ) : (
          <DataTable
            rows={data.states}
            rowKey={(s) => s.slug}
            caption="Live figures per state"
            pageSize={37}
            columns={[
              { key: "name", header: "State", render: (s) => s.name, sortable: true },
              { key: "zone", header: "Zone", render: (s) => s.zone, sortable: true },
              { key: "members", header: "Members", render: (s) => fmt(s.members), value: (s) => s.members, align: "right", sortable: true },
              { key: "new_this_week", header: "New this week", render: (s) => fmt(s.new_this_week), value: (s) => s.new_this_week, align: "right", sortable: true },
              { key: "leaders", header: "Field leaders", render: (s) => fmt(s.leaders), value: (s) => s.leaders, align: "right", sortable: true },
              { key: "projects", header: "Projects", render: (s) => fmt(s.projects), value: (s) => s.projects, align: "right", sortable: true },
              { key: "upcoming_events", header: "Events", render: (s) => fmt(s.upcoming_events), value: (s) => s.upcoming_events, align: "right", sortable: true },
            ]}
          />
        )}
      </Panel>
    </>
  );
}
