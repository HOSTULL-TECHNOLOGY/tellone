"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Notice } from "@/components/ui/Page";
import { api, errorMessage } from "@/lib/api";
import { formatNaira } from "@/lib/format";

/** GET /transparency/summary?month=YYYY-MM: generated from the finance ledger (received or cleared money only). */
type MonthSummary = {
  month: string;
  categories: { category: string; label: string; income_naira: number; contributions: number; spend_naira: number }[];
  income_naira: number;
  spend_naira: number;
  note?: string;
};

/** First month with a ledger (launch of membership and funding, PRD §20). */
const FIRST_MONTH = "2026-11";

function monthsSinceLaunch(): string[] {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" }));
  const out: string[] = [];
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push(key);
    if (key <= FIRST_MONTH) break;
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out; // newest first
}
const monthLabel = (key: string) => new Date(`${key}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

function toCsv(reports: MonthSummary[]): string {
  const rows = [["Month", "Category", "Income (NGN)", "Contributions", "Spend (NGN)"]];
  for (const r of reports) for (const c of r.categories) rows.push([r.month, c.label, String(c.income_naira), String(c.contributions), String(c.spend_naira)]);
  return rows.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\n") + "\n";
}

/** Live totals and the monthly tables, with a CSV of exactly the figures shown. */
export function TransparencyReport() {
  const [reports, setReports] = useState<MonthSummary[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all(monthsSinceLaunch().map((m) => api<MonthSummary>(`/transparency/summary?month=${m}`, { token: null })))
      .then(setReports)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <Notice tone="danger" title="The figures could not be loaded">{error} The figures are generated from the finance ledger each time this page opens.</Notice>;
  if (!reports) return <p className="small muted" aria-busy="true">Loading the figures from the finance ledger…</p>;

  const income = reports.reduce((n, r) => n + r.income_naira, 0);
  const count = reports.reduce((n, r) => n + r.categories.reduce((k, c) => k + c.contributions, 0), 0);
  return (
    <>
      <div className="counter-row" aria-live="polite">
        <div className="counter">
          <span className="small muted">Money received since {monthLabel(FIRST_MONTH)}</span>
          <span className="counter-num">{formatNaira(income)}</span>
          <span className="small muted">Received or cleared after checks. Held money is not counted.</span>
        </div>
        <div className="counter">
          <span className="small muted">Contributions recorded</span>
          <span className="counter-num">{count.toLocaleString("en-NG")}</span>
          <span className="small muted">Each one against a named contributor.</span>
        </div>
      </div>
      <div className="form-actions" style={{ margin: "var(--s4) 0" }}>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([toCsv(reports)], { type: "text/csv;charset=utf-8" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = "tbh-one-monthly-income-and-spend.csv";
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
          }}
        >
          <Download size={16} aria-hidden /> Download CSV
        </button>
      </div>
      {reports.map((r) => (
        <div key={r.month} className="table-wrap" style={{ marginBottom: 24 }}>
          <table className="ctable">
            <caption>{monthLabel(r.month)}</caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col" className="num">
                  Income
                </th>
                <th scope="col" className="num">
                  Contributions
                </th>
                <th scope="col" className="num">
                  Spend
                </th>
              </tr>
            </thead>
            <tbody>
              {r.categories.map((c) => (
                <tr key={c.category}>
                  <th scope="row">{c.label}</th>
                  <td className="num">{formatNaira(c.income_naira)}</td>
                  <td className="num">{c.contributions.toLocaleString("en-NG")}</td>
                  <td className="num">{formatNaira(c.spend_naira)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="num">{formatNaira(r.income_naira)}</td>
                <td className="num">{r.categories.reduce((k, c) => k + c.contributions, 0).toLocaleString("en-NG")}</td>
                <td className="num">{formatNaira(r.spend_naira)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ))}
      <p className="small muted">{reports[0]?.note ?? "Generated from the finance ledger."} Spend is reported from the payouts ledger once payouts go live.</p>
    </>
  );
}
