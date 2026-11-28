"use client";

import { useState } from "react";

/** "What a month could look like": a table on wider screens, cards with tabs on phones (Active shown first). */
export function ExampleMonths({ tiers, rows, title }: { tiers: { key: string; name: string; hours: string; total: string }[]; rows: [string, string, string, string][]; title: string }) {
  const [tab, setTab] = useState(1);
  return (
    <div className="em">
      <h3 className="cw-h3">{title}</h3>
      <div className="em-tabs" role="tablist" aria-label="Example months">
        {tiers.map((t, i) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === i} className={tab === i ? "is-on" : ""} onClick={() => setTab(i)}>
            {t.name}
            <span>{t.hours}</span>
          </button>
        ))}
      </div>
      <div className="em-card" role="tabpanel" aria-label={tiers[tab].name}>
        <ul role="list">
          {rows
            .filter((r) => r[tab + 1] !== "—")
            .map((r) => (
              <li key={r[0]}>
                <span>{r[0]}</span>
                <strong>{r[tab + 1]}</strong>
              </li>
            ))}
        </ul>
        <p className="em-total">
          Month total <strong>{tiers[tab].total}</strong>
        </p>
      </div>
      <div className="table-wrap em-table">
        <table className="rate-table">
          <thead>
            <tr>
              <th scope="col">Work</th>
              {tiers.map((t, i) => (
                <th key={t.key} scope="col" className={i === 1 ? "em-hl" : ""}>
                  {t.name}
                  <span className="small muted">
                    <br />
                    {t.hours}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>
                <td>{r[0]}</td>
                {[1, 2, 3].map((i) => (
                  <td key={i} className={i === 2 ? "em-hl" : ""}>
                    {r[i]}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Month total</th>
              {tiers.map((t, i) => (
                <th key={t.key} className={i === 1 ? "em-hl" : ""}>
                  {t.total}
                </th>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Share this page: WhatsApp and copy link. */
export function ShareRow({ message, url }: { message: string; url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="cw-share-row">
      <a className="btn btn-outline" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener">
        Share on WhatsApp
      </a>
      <button
        type="button"
        className="btn btn-outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
          } catch {}
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2500);
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}
