"use client";
import { useEffect, useRef, useState } from "react";
import { api, Avatar, ErrorNote, Spinner } from "./ui";

export type TwitchResult = { twitchId: string; login: string; displayName: string; avatarUrl: string };

/** Twitch-Suche mit Trefferliste (Admin und Einreichungsseite). Zum Zurücksetzen `key` ändern. */
export function TwitchUserPicker({
  endpoint,
  existing,
  selected,
  onSelect,
  autoFocus,
}: {
  endpoint: string;
  /** Twitch-IDs, die nicht mehr wählbar sind. */
  existing?: Set<string>;
  selected: TwitchResult | null;
  onSelect: (r: TwitchResult | null) => void;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TwitchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [autoFocus]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setError(null);
    onSelect(null);
    try {
      const r = await api<{ results: TwitchResult[] }>(`${endpoint}?q=${encodeURIComponent(q.trim())}`);
      setResults(r.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suche fehlgeschlagen.");
      setResults(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form onSubmit={search} className="flex gap-2">
        <input
          ref={inputRef}
          className="field"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Twitch-Benutzername, z. B. Mustafa123"
          aria-label="Twitch-Benutzername"
          maxLength={50}
        />
        <button className="btn btn-gold shrink-0" disabled={busy || q.trim().length < 2}>
          {busy ? <Spinner /> : "Suchen"}
        </button>
      </form>
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-4 max-h-[46dvh] space-y-2 overflow-auto pr-1">
        {results?.length === 0 && <p className="py-6 text-center text-sm text-stone-500">Keine Twitch-Nutzer gefunden.</p>}
        {results?.map((r) => {
          const already = existing?.has(r.twitchId) ?? false;
          const sel = selected?.twitchId === r.twitchId;
          return (
            <button
              key={r.twitchId}
              type="button"
              disabled={already}
              aria-pressed={sel}
              onClick={() => onSelect(r)}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                sel
                  ? "border-[var(--color-gold)] bg-[rgba(212,175,55,0.1)] shadow-[0_0_30px_-10px_rgba(212,175,55,0.6)]"
                  : "border-white/5 bg-black/30 hover:border-[var(--hairline)]"
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Avatar src={r.avatarUrl} alt="" size={48} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-stone-100">{r.displayName}</span>
                <span className="block truncate text-xs text-stone-500">twitch.tv/{r.login}</span>
              </span>
              {already ? (
                <span className="text-[0.65rem] tracking-[0.15em] text-stone-400 uppercase">Bereits nominiert</span>
              ) : sel ? (
                <span className="text-[var(--color-gold-light)]">✓</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </>
  );
}
