"use client";
import { useEffect, useRef, useState } from "react";
import type { PublicState } from "@/lib/types";

/**
 * Hält den öffentlichen Zustand per Server-Sent Events live.
 * Fällt bei Verbindungsproblemen automatisch auf Polling zurück und verbindet neu.
 */
export function useLiveState(initial: PublicState | null = null) {
  const [state, setState] = useState<PublicState | null>(initial);
  const [connected, setConnected] = useState(false);
  const versionRef = useRef<string>("");

  useEffect(() => {
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const apply = (s: PublicState) => {
      const key = `${s.eventId}:${s.version}`;
      if (key === versionRef.current) return;
      versionRef.current = key;
      setState(s);
    };

    const fetchOnce = async () => {
      try {
        const r = await fetch("/api/state", { cache: "no-store" });
        if (r.ok) apply(await r.json());
      } catch {}
    };

    const startPolling = () => {
      if (!poll) poll = setInterval(fetchOnce, 3000);
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource("/api/stream");
      es.addEventListener("state", (e) => {
        setConnected(true);
        stopPolling();
        try {
          apply(JSON.parse((e as MessageEvent).data));
        } catch {}
      });
      es.onerror = () => {
        setConnected(false);
        startPolling();
        if (es?.readyState === EventSource.CLOSED) {
          es.close();
          retry = setTimeout(connect, 3000);
        }
      };
    };

    void fetchOnce();
    // Serverless-Hosting (z. B. Netlify): keine Dauerverbindungen → schnelles, CDN-gecachtes Polling
    if (process.env.NEXT_PUBLIC_REALTIME_MODE === "poll") {
      setConnected(true);
      poll = setInterval(fetchOnce, 1200);
    } else {
      connect();
    }
    const onVisible = () => !document.hidden && void fetchOnce();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      es?.close();
      stopPolling();
      if (retry) clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return { state, connected };
}
