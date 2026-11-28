"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

export type Lga = { slug: string; name: string };

/**
 * LGAs of a state from the API (GET /geo/states/{slug}/lgas), so names and slugs are exactly what the server accepts.
 * `state` is a state slug ("lagos", "akwa-ibom", "fct"); an empty string gives an empty list.
 */
export function useLgas(state: string) {
  const [lgas, setLgas] = useState<Lga[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  useEffect(() => {
    setLgas([]);
    if (!state) {
      setStatus("idle");
      return;
    }
    const ctl = new AbortController();
    setStatus("loading");
    api<{ lgas: Lga[] }>(`/geo/states/${encodeURIComponent(state)}/lgas`, { token: null, signal: ctl.signal })
      .then((r) => {
        setLgas(r.lgas);
        setStatus("idle");
      })
      .catch((e) => {
        if ((e as Error)?.name !== "AbortError") setStatus("error");
      });
    return () => ctl.abort();
  }, [state]);
  return { lgas, status, options: lgas.map((l) => ({ value: l.slug, label: l.name })) };
}

export const LGA_LOAD_ERROR = "The list of LGAs could not be loaded. Check your connection and choose the state again.";
