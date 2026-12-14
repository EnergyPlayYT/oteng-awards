"use client";
import { useCallback, useEffect, useState } from "react";
import { Backdrop } from "@/components/Backdrop";
import { WordmarkInline } from "@/components/Wordmark";
import { api, ApiError, Avatar, ConfirmModal, ErrorNote, Spinner } from "@/components/ui";
import { placeTone } from "@/lib/results";
import { StatusPill, useAdminOverview, useToast } from "../shared";

type Action = "start" | "next" | "nextCategory" | "back" | "pause" | "resume";

/** Reveal-Kontrollpanel – nur für den Admin, getrennt von der öffentlichen Bühne. */
export default function RevealControl() {
  const { data, error, refresh } = useAdminOverview(1500);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [spoiler, setSpoiler] = useState(false);
  const [enterOpen, setEnterOpen] = useState(false);

  const reveal = data?.reveal;
  const results = data?.results;
  const cats = results?.categories ?? [];
  const cat = reveal && reveal.categoryIndex >= 0 && !reveal.finale ? cats[reveal.categoryIndex] : null;
  const total = cat?.groups.length ?? 0;
  const complete = Boolean(cat && reveal && reveal.revealedCount >= total);
  const nextGroup = cat && reveal && !complete ? cat.groups[reveal.revealedCount] : null;
  const isLastCat = reveal ? reveal.categoryIndex === cats.length - 1 : false;

  const act = useCallback(
    async (action: Action) => {
      if (!reveal || busy) return;
      setBusy(true);
      try {
        await api("/api/admin/reveal", {
          method: "POST",
          json: {
            action,
            expected: { categoryIndex: reveal.categoryIndex, revealedCount: reveal.revealedCount, finale: reveal.finale },
          },
        });
        // Kurze Sperre, damit die Animation auf der Bühne ablaufen kann und nichts doppelt ausgelöst wird
        if (action === "next" || action === "nextCategory" || action === "start") {
          setCooldown(true);
          const winnerNext = action === "next" && nextGroup?.place === 1;
          setTimeout(() => setCooldown(false), winnerNext ? 9000 : 4500);
        }
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "STALE")) toast.err(e);
      } finally {
        await refresh();
        setBusy(false);
      }
    },
    [reveal, busy, refresh, toast, nextGroup],
  );

  // Primäre Aktion je nach Zustand
  let primary: { label: string; action: Action; hint: string } | null = null;
  if (reveal && !reveal.paused) {
    if (reveal.finale) primary = null;
    else if (reveal.categoryIndex < 0) primary = { label: "Reveal starten", action: "start", hint: "Zeigt die erste Kategorie." };
    else if (!complete)
      primary = {
        label: nextGroup?.place === 1 ? "Gewinner enthüllen" : "Nächste Enthüllung",
        action: "next",
        hint:
          nextGroup?.place === 1
            ? "Startet die große Gewinner-Sequenz."
            : `Enthüllt Platz ${nextGroup?.place}${nextGroup && nextGroup.nominees.length > 1 ? " (geteilt)" : ""}.`,
      };
    else
      primary = {
        label: isLastCat ? "Abschluss zeigen" : "Nächste Kategorie",
        action: "nextCategory",
        hint: isLastCat ? "Zeigt den finalen Abschlussbildschirm." : `Weiter zu „${cats[reveal.categoryIndex + 1]?.name}“.`,
      };
  }

  // Tastatursteuerung: Leertaste/→ = primär, ← = zurück, P = Pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,button,a")) return;
      if ((e.key === " " || e.key === "ArrowRight") && primary && !cooldown) {
        e.preventDefault();
        void act(primary.action);
      } else if (e.key === "ArrowLeft") void act("back");
      else if (e.key.toLowerCase() === "p" && reveal) void act(reveal.paused ? "resume" : "pause");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, primary, cooldown, reveal]);

  if (!data) {
    return (
      <>
        <Backdrop density={0.3} />
        <main className="relative z-10 grid min-h-dvh place-items-center text-[var(--color-gold)]">
          {error ? <ErrorNote>{error}</ErrorNote> : <Spinner />}
        </main>
      </>
    );
  }

  return (
    <>
      <Backdrop density={0.25} intensity={0.6} />
      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <WordmarkInline />
            <span className="eyebrow hidden sm:inline">Reveal-Steuerung</span>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill status={data.event.status} />
            <a href="/admin" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">← Dashboard</a>
          </div>
        </header>

        {data.event.status !== "REVEAL" ? (
          <div className="panel mx-auto mt-16 max-w-xl p-8 text-center">
            <p className="eyebrow">Reveal-Modus</p>
            <h1 className="font-serif mt-3 text-3xl text-stone-100">
              {data.event.status === "CLOSED" ? "Bereit für die Verleihung" : "Noch nicht verfügbar"}
            </h1>
            <p className="mt-4 text-sm text-stone-400">
              {data.event.status === "CLOSED"
                ? "Das Voting ist beendet. Aktiviere den Reveal-Modus, um die öffentliche Bühne in den Präsentationsmodus zu schalten."
                : "Der Reveal-Modus kann erst aktiviert werden, wenn das Voting beendet wurde."}
            </p>
            {data.event.status === "CLOSED" && (
              <button className="btn btn-gold mt-8" onClick={() => setEnterOpen(true)}>
                ✦ Reveal-Modus starten
              </button>
            )}
          </div>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            {/* Live-Vorschau der Bühne */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Live-Vorschau · /reveal</p>
                <a href="/reveal" target="_blank" className="text-xs text-stone-400 hover:text-[var(--color-gold-light)]">
                  In neuem Fenster öffnen ↗
                </a>
              </div>
              <div className="overflow-hidden rounded-2xl border border-[var(--hairline)] bg-black shadow-2xl" style={{ aspectRatio: "16 / 9" }}>
                <iframe src="/reveal" title="Bühnen-Vorschau" className="h-full w-full" />
              </div>
              <p className="text-xs leading-relaxed text-stone-500">
                Diese Vorschau zeigt exakt das, was Zuschauer und OBS sehen. Das Kontrollpanel selbst ist nie Teil der
                öffentlichen Ansicht. Tastatur: <kbd className="text-stone-300">Leertaste</kbd>/<kbd className="text-stone-300">→</kbd>{" "}
                weiter, <kbd className="text-stone-300">←</kbd> zurück, <kbd className="text-stone-300">P</kbd> Pause.
              </p>
            </section>

            {/* Steuerung */}
            <section className="space-y-5">
              <div className="panel p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <p className="eyebrow">Status</p>
                  {reveal?.paused && <span className="pill live text-amber-300"><span className="dot" /> Pausiert</span>}
                </div>
                <div className="mt-3">
                  {reveal?.finale ? (
                    <h2 className="font-display gold-text text-2xl">Abschlussbildschirm</h2>
                  ) : cat ? (
                    <>
                      <div className="text-xs tracking-[0.2em] text-stone-400 uppercase">
                        Kategorie {reveal!.categoryIndex + 1} / {cats.length}
                      </div>
                      <h2 className="font-display gold-text mt-1 text-2xl">{cat.name}</h2>
                      <div className="mt-4 flex gap-1.5">
                        {cat.groups.map((g, i) => (
                          <span
                            key={i}
                            title={`Platz ${g.place}`}
                            className={`h-2 flex-1 rounded-full ${i < reveal!.revealedCount ? "bg-[var(--color-gold)]" : "bg-white/10"}`}
                          />
                        ))}
                      </div>
                      <div className="mt-2 text-xs text-stone-400">
                        {reveal!.revealedCount} von {total} Platzierungen enthüllt
                      </div>
                    </>
                  ) : (
                    <h2 className="font-display gold-text text-2xl">Eröffnungsbildschirm</h2>
                  )}
                </div>

                <button
                  className="btn btn-gold mt-6 w-full !min-h-16 !text-base"
                  disabled={!primary || busy || cooldown}
                  onClick={() => primary && act(primary.action)}
                >
                  {busy ? <Spinner /> : cooldown ? "Animation läuft…" : primary?.label ?? (reveal?.paused ? "Pausiert" : "Verleihung abgeschlossen")}
                </button>
                {primary && <p className="mt-2 text-center text-xs text-stone-500">{primary.hint}</p>}
                {cat && !complete && (
                  <p className="mt-1 text-center text-[0.7rem] text-stone-600">
                    „Nächste Kategorie“ ist erst möglich, wenn alle Platzierungen enthüllt sind.
                  </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <button
                    className="btn btn-ghost"
                    disabled={busy || !reveal || reveal.paused || (reveal.categoryIndex < 0 && !reveal.finale)}
                    onClick={() => act("back")}
                  >
                    ← Zurück
                  </button>
                  <button className="btn btn-ghost" disabled={busy || !reveal} onClick={() => act(reveal?.paused ? "resume" : "pause")}>
                    {reveal?.paused ? "▶ Fortsetzen" : "❚❚ Pausieren"}
                  </button>
                </div>
              </div>

              {/* Spoiler: was als Nächstes kommt (nur auf dem Admin-Gerät) */}
              <div className="panel p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <p className="eyebrow">Als Nächstes</p>
                  <button className="btn btn-ghost !min-h-8 !px-3 !text-[0.6rem]" onClick={() => setSpoiler((s) => !s)}>
                    {spoiler ? "Verbergen" : "Spoiler zeigen"}
                  </button>
                </div>
                {nextGroup ? (
                  <div className="mt-4">
                    <div className={`text-sm font-bold tracking-[0.15em] ${toneClass(nextGroup.place)}`}>
                      {nextGroup.place === 1 ? "GEWINNER" : `${nextGroup.place}. PLATZ`}
                      {nextGroup.nominees.length > 1 && " (geteilt)"}
                    </div>
                    {spoiler ? (
                      <div className="mt-3 space-y-2">
                        {nextGroup.nominees.map((n) => (
                          <div key={n.id} className="flex items-center gap-3">
                            <Avatar src={n.avatarUrl} alt="" size={36} />
                            <span className="font-semibold text-stone-100">{n.displayName}</span>
                            <span className="ml-auto text-sm text-stone-400">{nextGroup.votes} Stimmen</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-stone-500">Verdeckt.</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-stone-500">
                    {reveal?.finale ? "Alle Kategorien enthüllt." : complete ? "Diese Kategorie ist vollständig enthüllt." : "—"}
                  </p>
                )}
              </div>

              {/* Ablauf */}
              <div className="panel p-5 sm:p-6">
                <p className="eyebrow">Ablauf</p>
                <ol className="mt-4 space-y-2">
                  {cats.map((c, i) => {
                    const doneCat = reveal && (reveal.finale || i < reveal.categoryIndex || (i === reveal.categoryIndex && complete));
                    const current = reveal && !reveal.finale && i === reveal.categoryIndex;
                    return (
                      <li
                        key={c.id}
                        className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm ${
                          current ? "border-[var(--color-gold)] bg-[rgba(212,175,55,0.08)]" : "border-white/5"
                        }`}
                      >
                        <span className="w-5 text-center text-stone-500">{i + 1}</span>
                        <span className={`flex-1 truncate ${current ? "text-[var(--color-gold-light)]" : "text-stone-300"}`}>{c.name}</span>
                        <span className="text-xs text-stone-500">{doneCat ? "✓" : current ? "läuft" : ""}</span>
                      </li>
                    );
                  })}
                  <li className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm ${reveal?.finale ? "border-[var(--color-gold)] bg-[rgba(212,175,55,0.08)]" : "border-white/5"}`}>
                    <span className="w-5 text-center text-stone-500">★</span>
                    <span className="flex-1 text-stone-300">Abschluss</span>
                  </li>
                </ol>
              </div>
            </section>
          </div>
        )}
      </main>

      <ConfirmModal
        open={enterOpen}
        title="Reveal-Modus starten?"
        confirmLabel="Reveal-Modus aktivieren"
        busy={busy}
        onCancel={() => setEnterOpen(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await api("/api/admin/event", { method: "POST", json: { action: "reveal" } });
            setEnterOpen(false);
          } catch (e) {
            toast.err(e);
          } finally {
            await refresh();
            setBusy(false);
          }
        }}
      >
        <p>Die öffentliche Bühne wechselt in den Präsentationsmodus und zeigt den Eröffnungsbildschirm.</p>
      </ConfirmModal>
      {toast.node}
    </>
  );
}

function toneClass(place: number) {
  const t = placeTone(place);
  return t === "gold" ? "text-[var(--color-gold)]" : t === "silver" ? "text-[var(--color-silver)]" : t === "bronze" ? "text-[var(--color-bronze)]" : "text-white";
}
