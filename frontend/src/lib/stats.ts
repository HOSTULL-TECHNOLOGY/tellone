import { site } from "@/config/site";

export type LiveStats = {
  members: number;
  joinedToday: number;
  /** Not provided by the API yet (no all-time total endpoint), so 0 and therefore never shown. */
  raisedNaira: number;
  /** The opt-in "just joined" feed is not built yet, so this is always empty. */
  recent: { firstName: string; state: string; minutesAgo: number }[];
  updatedAt: string;
  /** Always false: the counters only ever show real figures. */
  demo: boolean;
};

/** Server-side (Node hosting only): no live source is wired here; the website reads /api/v1/stats/members instead. */
export async function getStats(): Promise<LiveStats | null> {
  return null;
}

/** Which counters are big enough to show publicly (see site.liveThresholds). Below a threshold the site shows momentum messages. */
export function visibleStats(s: LiveStats | null) {
  const t = site.liveThresholds;
  return {
    members: !!s && s.members >= t.members,
    today: !!s && s.joinedToday >= t.joinedToday,
    raised: !!s && s.raisedNaira >= t.raisedNaira,
  };
}
