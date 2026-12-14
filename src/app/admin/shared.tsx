"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/components/ui";
import type { AdminOverviewDTO } from "./types";

/** Lädt die Admin-Übersicht und hält sie per Polling aktuell. */
export function useAdminOverview(intervalMs = 2500) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const d = await api<AdminOverviewDTO>("/api/admin/overview");
      if (alive.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (alive.current) setError(e instanceof Error ? e.message : "Fehler beim Laden");
    }
  }, [router]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const t = setInterval(() => !document.hidden && void refresh(), intervalMs);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [refresh, intervalMs]);

  return { data, error, refresh };
}

export const STATUS_META: Record<string, { label: string; color: string; live?: boolean }> = {
  SETUP: { label: "Vorbereitung", color: "text-sky-300" },
  VOTING: { label: "Voting läuft", color: "text-emerald-300", live: true },
  CLOSED: { label: "Voting beendet", color: "text-amber-300" },
  REVEAL: { label: "Reveal-Modus", color: "text-red-300", live: true },
};

export function StatusPill({ status }: { status: string }) {
  const m = STATUS_META[status] ?? STATUS_META.SETUP;
  return (
    <span className={`pill ${m.live ? "live" : ""} ${m.color}`}>
      <span className="dot" /> {m.label}
    </span>
  );
}

export function useToast() {
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  const node = toast ? (
    <div className="fixed inset-x-0 bottom-5 z-[70] flex justify-center px-4" role="status">
      <div
        className={`animate-fade-up rounded-2xl border px-5 py-3 text-sm shadow-2xl backdrop-blur ${
          toast.kind === "ok"
            ? "border-[var(--hairline)] bg-black/80 text-[var(--color-gold-light)]"
            : "border-red-400/40 bg-red-950/80 text-red-100"
        }`}
      >
        {toast.msg}
      </div>
    </div>
  ) : null;
  return {
    node,
    ok: (msg: string) => setToast({ msg, kind: "ok" }),
    err: (e: unknown) => setToast({ msg: e instanceof Error ? e.message : String(e), kind: "err" }),
  };
}
