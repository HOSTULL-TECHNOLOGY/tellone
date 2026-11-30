/**
 * News articles and events written by the National team in the dashboard (Content & media) and served by the API.
 * Article bodies use a simple text format that anyone can type:
 *   a blank line starts a new paragraph · "## " starts a heading · "- " starts a list item · "> " starts a quote
 */

export type Article = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  category: string;
  category_label: string;
  author_name: string;
  status: "draft" | "review" | "published" | "archived";
  published_at: string | null;
  updated_at: string | null;
  body?: string;
  sources?: string | null;
};

export type EventItem = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  online_url: string | null;
  state: string | null;
  state_slug: string | null;
  lga: string | null;
  lga_slug: string | null;
  organiser: string;
  status: "draft" | "review" | "published" | "cancelled";
  published_at: string | null;
  updated_at: string | null;
  description?: string;
};

export type Block = { h?: string; p?: string; list?: string[]; quote?: string };

/** Turns the typed text into headings, paragraphs, lists and quotes. Never interprets HTML. */
export function parseBody(text: string): Block[] {
  const out: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.length === 1 && /^#{1,3} /.test(lines[0])) out.push({ h: lines[0].replace(/^#{1,3} /, "") });
    else if (lines.every((l) => /^\s*[-*•] /.test(l))) out.push({ list: lines.map((l) => l.replace(/^\s*[-*•] /, "")) });
    else if (lines.every((l) => /^> ?/.test(l))) out.push({ quote: lines.map((l) => l.replace(/^> ?/, "")).join(" ") });
    else {
      // A heading line followed by text in the same chunk
      if (/^#{1,3} /.test(lines[0])) {
        out.push({ h: lines[0].replace(/^#{1,3} /, "") });
        lines.shift();
      }
      out.push({ p: lines.join(" ") });
    }
  }
  return out;
}

/** Sources are typed one per line: "Label" or "Label — https://link". */
export function parseSources(text: string | null | undefined): { label: string; url?: string }[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.*?)\s*(?:—|–|-)?\s*(https?:\/\/\S+)\s*$/);
      return m ? { label: m[1].trim() || m[2], url: m[2] } : { label: l };
    });
}

const WAT: Intl.DateTimeFormatOptions = { timeZone: "Africa/Lagos" };
export const watDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { ...WAT, weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const watClock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { ...WAT, hour: "2-digit", minute: "2-digit" });
export const watMonth = (iso: string) => new Date(iso).toLocaleString("en-GB", { ...WAT, month: "short" });
export const watDate = (iso: string) => new Date(iso).toLocaleString("en-GB", { ...WAT, day: "numeric" });
export const pubDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { ...WAT, day: "numeric", month: "long", year: "numeric" }) : "");

/** "Sat 12 Dec 2026, 16:00–18:00 WAT" */
export function whenText(e: Pick<EventItem, "starts_at" | "ends_at">) {
  const end = e.ends_at ? (watDay(e.ends_at) === watDay(e.starts_at) ? `–${watClock(e.ends_at)}` : ` to ${watDay(e.ends_at)}, ${watClock(e.ends_at)}`) : "";
  return `${watDay(e.starts_at)}, ${watClock(e.starts_at)}${end} WAT`;
}

export function placeText(e: Pick<EventItem, "venue" | "online_url" | "lga" | "state">) {
  const where = [e.venue, e.lga, e.state].filter(Boolean).join(", ");
  return where || (e.online_url ? "Online" : "");
}

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

/** An .ics calendar file as a data link, so "Add to calendar" works without a server round-trip. */
export function icsDataUri(e: EventItem, pageUrl: string) {
  const end = e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 2 * 3600_000).toISOString();
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TBH One//Events//EN",
    "BEGIN:VEVENT",
    `UID:event-${e.id}@tbhone.com`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(e.starts_at)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(placeText(e) || "Online")}`,
    `DESCRIPTION:${esc(`${e.summary}\nOrganiser: ${e.organiser}\n${pageUrl}`)}`,
    `URL:${pageUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}
