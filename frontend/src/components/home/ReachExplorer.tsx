"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MapPinned } from "lucide-react";
import { states, type State } from "@/data/states";
import { nigeriaMapPaths, nigeriaMapViewBox } from "@/data/nigeria-map";

const ZONES: { zone: State["zone"]; fill: string }[] = [
  { zone: "North West", fill: "#0f4d02" },
  { zone: "North East", fill: "#2f7a1c" },
  { zone: "North Central", fill: "#5fae45" },
  { zone: "South West", fill: "#8fcf74" },
  { zone: "South East", fill: "#b5e0a2" },
  { zone: "South South", fill: "#d9eccf" },
];
const fillOf = (z: State["zone"]) => ZONES.find((x) => x.zone === z)?.fill ?? "#d9eccf";

/**
 * Clickable map of Nigeria's 36 states and the FCT, shaded by geopolitical zone. Selecting a state shows reference
 * facts (zone, capital, LGAs and INEC's ward count) and the live member count (shown once a state has 10 or more), with
 * links to the state page and the ward finder. No estimated figures.
 */
export function ReachExplorer({ stateHref, wardCounts, findHref }: { stateHref: Record<string, string>; wardCounts: Record<string, number>; findHref: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // Live members per state (null = fewer than 10, so no small group can be singled out); hidden if it cannot load
  const [members, setMembers] = useState<Record<string, number | null> | null>(null);
  useEffect(() => {
    api<{ states: Record<string, number | null> }>("/stats/states", { token: null })
      .then((r) => setMembers(r.states))
      .catch(() => setMembers(null));
  }, []);
  const st = sel ? states.find((s) => s.slug === sel) : undefined;
  const hovered = hover ? states.find((s) => s.slug === hover) : undefined;
  const fmt = (n: number) => n.toLocaleString("en-NG");

  return (
    <div className="reach">
      <div className="reach-left">
        <figure className="reach-map">
          <figcaption className="reach-map-cap">Nigeria — click a state</figcaption>
          <svg viewBox={nigeriaMapViewBox} role="group" aria-label="Map of Nigeria's states" className="reach-svg">
            {states.map((s) => {
              const d = nigeriaMapPaths[s.slug];
              if (!d) return null;
              const on = sel === s.slug;
              return (
                <path
                  key={s.slug}
                  d={d}
                  className={`reach-state${on ? " is-on" : ""}`}
                  style={{ ["--fill" as string]: fillOf(s.zone) }}
                  role="button"
                  tabIndex={0}
                  aria-label={s.name}
                  aria-pressed={on}
                  onClick={() => setSel(s.slug)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSel(s.slug);
                    }
                  }}
                  onMouseEnter={() => setHover(s.slug)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(s.slug)}
                  onBlur={() => setHover(null)}
                />
              );
            })}
          </svg>
          <p className="reach-map-hover" aria-hidden>
            {hovered ? hovered.name : " "}
          </p>
          <ul className="reach-zones" aria-label="Geopolitical zones">
            {ZONES.map((z) => (
              <li key={z.zone}>
                <i style={{ background: z.fill }} aria-hidden /> {z.zone}
              </li>
            ))}
          </ul>
          <label className="reach-select">
            <span className="sr-only">Or choose a state</span>
            <select value={sel ?? ""} onChange={(e) => e.target.value && setSel(e.target.value)}>
              <option value="">Or choose a state…</option>
              {states.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </figure>
      </div>

      <div className="reach-panel" aria-live="polite">
        <div className="reach-panel-head">
          <h3>{st ? (st.slug === "fct" ? "Federal Capital Territory" : `${st.name} State`) : "Select a state"}</h3>
          <p>{st ? `${st.zone} · capital ${st.capital}` : "Click a state on the map, or choose one from the list, to see it and find your ward there."}</p>
        </div>
        {st ? (
          <div className="reach-panel-body">
            <dl className="reach-figs">
              <div>
                <dt>LGAs</dt>
                <dd>{fmt(st.lgas)}</dd>
              </div>
              <div>
                <dt>Electoral wards</dt>
                <dd>{fmt(wardCounts[st.slug] ?? 0)}</dd>
              </div>
              {members && (
                <div>
                  <dt>Members</dt>
                  <dd className={members[st.slug] == null ? "reach-small" : undefined}>{members[st.slug] == null ? "Fewer than 10" : fmt(members[st.slug] as number)}</dd>
                </div>
              )}
            </dl>
            <div className="reach-actions">
              <Link href={stateHref[st.slug]} className="btn btn-primary">
                TBH One in {st.name}
              </Link>
              <Link href={findHref} className="btn btn-outline">
                Find your ward
              </Link>
            </div>
          </div>
        ) : (
          <div className="reach-empty">
            <MapPinned size={44} aria-hidden strokeWidth={1.4} />
            <p className="reach-empty-title">No state selected</p>
            <p className="reach-empty-text">Every state is organised LGA by LGA and ward by ward: one ward leader for each of the 8,809 wards.</p>
          </div>
        )}
        <p className="reach-source small muted">LGAs and wards: INEC. Members: live count by home state, shown once a state has 10 or more.</p>
      </div>
    </div>
  );
}
