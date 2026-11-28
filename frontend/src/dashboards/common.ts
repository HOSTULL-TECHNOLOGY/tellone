/** Small helpers shared by dashboard screens. */

/** Save text as a file in the browser (member ID card, exports). */
export function download(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A date (or date and time) in West Africa Time, e.g. "28 Nov 2026". */
export const fmtDate = (iso: string, time = false) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: time ? undefined : "numeric", hour: time ? "2-digit" : undefined, minute: time ? "2-digit" : undefined, timeZone: "Africa/Lagos" });

/** Database times from the API are UTC without a zone ("2026-11-28 10:00:00"); ISO strings pass through. */
export const utcDate = (s: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s.replace(" ", "T")}Z`);

/** An API time shown in West Africa Time, e.g. "28 Nov 2026, 11:00". */
export const watTime = (s: string | null | undefined) =>
  s ? utcDate(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "–";

/** Naira, whole amounts: ₦25,000. */
export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

/** CSV text from rows of cells. */
export const csv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((c) => { const v = String(c); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(",")).join("\n") + "\n";
