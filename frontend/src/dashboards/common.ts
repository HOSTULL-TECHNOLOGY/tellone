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
