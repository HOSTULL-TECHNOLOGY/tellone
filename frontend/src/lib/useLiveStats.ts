"use client";

import { useEffect, useState } from "react";
import type { LiveStats } from "./stats";
import { api } from "./api";

// One shared poller for the ticker, the home page block and the footer band.
let current: LiveStats | null = null;
let timer: number | null = null;
const subs = new Set<(s: LiveStats | null) => void>();

/** WEB-2: the real member count from the API (GET /stats/members, cached by the server for 60 seconds). */
async function load() {
  try {
    const r = await api<{ total: number; joined_today: number; updated_at: string }>("/stats/members", { token: null });
    current = { members: r.total, joinedToday: r.joined_today, raisedNaira: 0, recent: [], updatedAt: r.updated_at, demo: false };
  } catch {
    // keep the last good value (offline, or the API is briefly unavailable)
  }
  subs.forEach((f) => f(current));
}

/** Refreshes every 60 seconds (WEB-2). Returns null until data arrives or if the API cannot be reached. */
export function useLiveStats(): LiveStats | null {
  const [s, setS] = useState<LiveStats | null>(current);
  useEffect(() => {
    subs.add(setS);
    if (timer === null) {
      void load();
      timer = window.setInterval(load, 60_000);
    } else setS(current);
    return () => {
      subs.delete(setS);
      if (subs.size === 0 && timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
  }, []);
  return s;
}
