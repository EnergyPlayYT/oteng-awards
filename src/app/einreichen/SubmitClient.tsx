"use client";
import { useCallback, useEffect, useState } from "react";
import { Backdrop } from "@/components/Backdrop";
import { WordmarkInline } from "@/components/Wordmark";
import { api, Avatar, ErrorNote, Spinner, TwitchGlyph } from "@/components/ui";
import { ClipPlayerModal, ClipThumb } from "@/components/clips";
import { TwitchUserPicker, type TwitchResult } from "@/components/TwitchUserPicker";
import { useLiveState } from "@/components/useLiveState";
import { formatDuration, parseClipUrl } from "@/lib/clip-url";
import type { ClipInfo } from "@/lib/types";
import type { SubmissionPageDTO, SubmissionType } from "@/lib/submission-types";

type Me = { user: { displayName: string; avatarUrl: string } | null };

const KINDS: { type: SubmissionType; icon: string; title: string; text: string }[] = [
  { type: "CATEGORY", icon: "✦", title: "Neue Kategorie", text: "Dir fehlt ein Award? Schlag eine eigene Kategorie vor." },
  { type: "CANDIDATE", icon: "♛", title: "Kandidat", text: "Nominiere einen Twitch-Account für eine Kategorie." },
  { type: "CLIP", icon: "▶", title: "Twitch-Clip", text: "Reiche den legendärsten Moment des Jahres ein." },
];
const KIND_LABEL: Record<SubmissionType, string> = { CATEGORY: "Kategorie", CANDIDATE: "Kandidat", CLIP: "Clip" };

export default function SubmitClient() {
  const { state } = useLiveState();
  const [me, setMe] = useState<Me | null>(null);
  const [page, setPage] = useState<SubmissionPageDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [m, p] = await Promise.all([api<Me>("/api/me"), api<SubmissionPageDTO>("/api/submissions")]);
      setMe(m);
      setPage(p);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Fehler beim Laden.");
    }
  }, []);

  // Neu laden, sobald sich das Event ändert (neue Kategorie, Votingstart …)
  useEffect(() => void load(), [load, state?.eventId, state?.version]);

  const submit: OnSubmit = async (body, message) => {
    await api("/api/submissions", { method: "POST", json: body });
    setDone(message);
    await load();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <Backdrop density={0.6} />
      <main className="relative z-10 mx-auto min-h-dvh max-w-5xl px-4 pb-24 pt-6 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <a href="/" aria-label="Zur Startseite"><WordmarkInline /></a>
          {me?.user ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-sm font-semibold text-stone-100 sm:inline">{me.user.displayName}</span>
              <Avatar src={me.user.avatarUrl} alt={me.user.displayName} size={40} />
            </div>
          ) : (
            <a href="/" className="text-xs text-stone-400 hover:text-[var(--color-gold-light)]">← Zurück</a>
          )}
        </header>

        {!page || !me ? (
          <div className="grid min-h-[60dvh] place-items-center text-[var(--color-gold)]">
            {loadError ? <ErrorNote>{loadError}</ErrorNote> : <Spinner />}
          </div>
        ) : !page.open ? (
          <section className="mx-auto mt-24 max-w-xl text-center">
            <p className="eyebrow">Einreichung beendet</p>
            <h1 className="font-serif mt-5 text-4xl text-stone-100 sm:text-5xl">Die Nominierungen stehen fest.</h1>
            <p className="mt-5 text-sm leading-relaxed text-stone-400">
              Vorschläge sind nur vor dem Start des Votings möglich. Danke an alle, die mitgemacht haben!
            </p>
            <a href="/" className="btn btn-gold mt-10">Zur Startseite</a>
          </section>
        ) : (
          <>
            <section className="mt-14 text-center sm:mt-20">
              <p className="eyebrow animate-fade-up">Deine Stimme vor der Stimme</p>
              <h1 className="font-display gold-text animate-fade-up delay-1 mt-5 text-3xl leading-tight tracking-wide sm:text-5xl">
                NOMINIERUNGEN &amp; CLIPS EINREICHEN
              </h1>
              <p className="animate-fade-up delay-2 mx-auto mt-5 max-w-xl text-[0.95rem] leading-relaxed text-stone-400">
                Schlag Kategorien, Kandidaten und Clips vor. Jede Einsendung wird vom Team geprüft, bevor sie ins Voting kommt.
              </p>
            </section>

            {done && (
              <div role="status" className="animate-fade-up mx-auto mt-8 max-w-xl rounded-2xl border border-[var(--color-gold)] bg-[rgba(212,175,55,0.1)] px-5 py-4 text-center text-sm text-[var(--color-gold-light)]">
                ✓ {done}
              </div>
            )}

            {!me.user ? (
              <div className="panel animate-fade-up delay-3 mx-auto mt-12 max-w-xl p-8 text-center">
                <p className="font-serif relative text-2xl text-stone-100">Zum Einreichen kurz anmelden</p>
                <p className="relative mt-3 text-sm leading-relaxed text-stone-400">
                  Damit jede Einsendung einem echten Twitch-Account gehört. Gespeichert werden nur Benutzername, Profilbild und Twitch-ID.
                </p>
                <a href="/api/auth/twitch/login?next=einreichen" className="btn btn-twitch relative mt-7">
                  <TwitchGlyph size={20} /> Mit Twitch anmelden
                </a>
              </div>
            ) : (
              <>
                <SubmitForms categories={page.categories} onSubmit={submit} onKindChange={() => setDone(null)} />
                {page.mine.length > 0 && (
                  <section className="mt-14">
                    <p className="eyebrow">Deine Einsendungen ({page.mine.length})</p>
                    <ul className="mt-4 space-y-2">
                      {page.mine.map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-white/5 bg-black/35 px-4 py-3 text-sm">
                          <span className="w-20 text-[0.65rem] font-bold tracking-[0.18em] text-[var(--color-gold)] uppercase">{KIND_LABEL[m.type]}</span>
                          <span className="min-w-0 flex-1 truncate font-semibold text-stone-100">
                            {m.title}
                            {m.categoryName && <span className="font-normal text-stone-500"> · {m.categoryName}</span>}
                          </span>
                          <span className="text-xs text-stone-500">{new Date(m.createdAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}

export type Picked = TwitchResult | Omit<ClipInfo, "id">;
type Body =
  | { type: "CATEGORY"; name: string; abbreviation: string; description: string; reason: string }
  | { type: "CANDIDATE"; categoryId: string; twitchId: string }
  | { type: "CLIP"; url: string };
/** `picked` enthält das gewählte Profil bzw. den geladenen Clip (nur zur Anzeige, der Server prüft selbst). */
export type OnSubmit = (body: Body, message: string, picked?: Picked) => Promise<void>;

const LIVE_ENDPOINTS = { search: "/api/submissions/twitch-search", clip: "/api/submissions/clip-preview" };

/** Auswahl und Formulare. Auch der Testbereich im Admin nutzt sie, mit eigenen Endpunkten. */
export function SubmitForms({
  categories,
  onSubmit,
  onKindChange,
  endpoints = LIVE_ENDPOINTS,
}: {
  categories: SubmissionPageDTO["categories"];
  onSubmit: OnSubmit;
  onKindChange?: () => void;
  endpoints?: typeof LIVE_ENDPOINTS;
}) {
  const [kind, setKind] = useState<SubmissionType | null>(null);
  const submit: OnSubmit = async (...args) => {
    await onSubmit(...args);
    setKind(null);
  };
  return (
    <>
      <div className="mt-12 grid gap-3 sm:grid-cols-3 sm:gap-5">
        {KINDS.map((k) => (
          <button
            key={k.type}
            className="nominee-card !items-start !px-6 !py-6 !text-left"
            data-selected={kind === k.type}
            aria-pressed={kind === k.type}
            onClick={() => {
              onKindChange?.();
              setKind(kind === k.type ? null : k.type);
            }}
          >
            <span className="text-2xl text-[var(--color-gold)]" aria-hidden>{k.icon}</span>
            <span className="font-serif text-2xl text-stone-100">{k.title}</span>
            <span className="text-sm leading-relaxed text-stone-400">{k.text}</span>
          </button>
        ))}
      </div>
      {kind && (
        <section className="panel animate-fade-up mt-6 p-5 sm:p-8" key={kind}>
          <div className="relative">
            {kind === "CATEGORY" && <CategoryForm onSubmit={submit} />}
            {kind === "CANDIDATE" && (
              <CandidateForm categories={categories.filter((c) => c.type === "CANDIDATE")} onSubmit={submit} endpoint={endpoints.search} />
            )}
            {kind === "CLIP" && <ClipForm onSubmit={submit} endpoint={endpoints.clip} />}
          </div>
        </section>
      )}
    </>
  );
}

/** Absenden mit Ladezustand und Fehlermeldung. */
function useSubmit(onSubmit: OnSubmit) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send: OnSubmit = async (body, message, picked) => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(body, message, picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Einsendung fehlgeschlagen.");
      setBusy(false);
    }
  };
  return { busy, error, setError, send };
}

function CategoryForm({ onSubmit }: { onSubmit: OnSubmit }) {
  const [name, setName] = useState("");
  const [abbreviation, setAbbr] = useState("");
  const [description, setDesc] = useState("");
  const [reason, setReason] = useState("");
  const { busy, error, send } = useSubmit(onSubmit);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send({ type: "CATEGORY", name, abbreviation, description, reason }, `Danke! „${name.trim()}“ wurde eingereicht.`);
      }}
    >
      <h2 className="font-serif text-2xl text-stone-100">Neue Kategorie vorschlagen</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_180px]">
        <div>
          <label className="label" htmlFor="sn">Name der Kategorie *</label>
          <input id="sn" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Lurker of the Year" required minLength={2} maxLength={60} />
        </div>
        <div>
          <label className="label" htmlFor="sa">Abkürzung</label>
          <input id="sa" className="field" value={abbreviation} onChange={(e) => setAbbr(e.target.value)} placeholder="LOTY" maxLength={12} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="sd">Beschreibung (optional)</label>
          <textarea id="sd" className="field min-h-20 resize-y" value={description} onChange={(e) => setDesc(e.target.value)} placeholder="Wofür wird der Award verliehen?" maxLength={240} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="sr">Begründung (optional)</label>
          <textarea id="sr" className="field min-h-20 resize-y" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Warum sollte es diese Kategorie geben?" maxLength={500} />
        </div>
      </div>
      <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
      <button className="btn btn-gold mt-5 w-full sm:w-auto" disabled={busy || name.trim().length < 2}>
        {busy && <Spinner />} Kategorie einreichen
      </button>
    </form>
  );
}

function CandidateForm({ categories, onSubmit, endpoint }: { categories: SubmissionPageDTO["categories"]; onSubmit: OnSubmit; endpoint: string }) {
  const [categoryId, setCategoryId] = useState("");
  const [selected, setSelected] = useState<TwitchResult | null>(null);
  const { busy, error, setError, send } = useSubmit(onSubmit);
  const category = categories.find((c) => c.id === categoryId);

  if (categories.length === 0)
    return <p className="py-6 text-center text-sm text-stone-400">Aktuell gibt es keine Kategorie für Kandidaten. Schlag doch eine vor!</p>;

  return (
    <div>
      <h2 className="font-serif text-2xl text-stone-100">Kandidaten vorschlagen</h2>
      <p className="label mt-6">1. Kategorie wählen</p>
      <div role="radiogroup" aria-label="Kategorie" className="grid gap-2 sm:grid-cols-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={categoryId === c.id}
            onClick={() => {
              setCategoryId(c.id);
              setError(null);
            }}
            className={`rounded-2xl border px-4 py-3 text-left transition ${
              categoryId === c.id ? "border-[var(--color-gold)] bg-[rgba(212,175,55,0.1)]" : "border-white/5 bg-black/30 hover:border-[var(--hairline)]"
            }`}
          >
            <span className="block font-semibold text-stone-100">{c.name}</span>
            {c.description && <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">{c.description}</span>}
          </button>
        ))}
      </div>
      <p className="label mt-7">2. Twitch-Account suchen</p>
      <TwitchUserPicker
        endpoint={endpoint}
        selected={selected}
        onSelect={(r) => {
          setSelected(r);
          setError(null);
        }}
      />
      <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
      <button
        type="button"
        className="btn btn-gold mt-5 w-full !whitespace-normal sm:w-auto"
        disabled={busy || !category || !selected}
        onClick={() =>
          void send(
            { type: "CANDIDATE", categoryId, twitchId: selected!.twitchId },
            `Danke! ${selected!.displayName} wurde für „${category!.name}“ vorgeschlagen.`,
            selected!,
          )
        }
      >
        {busy && <Spinner />} {selected && category ? `${selected.displayName} vorschlagen` : "Kandidaten einreichen"}
      </button>
    </div>
  );
}

function ClipForm({ onSubmit, endpoint }: { onSubmit: OnSubmit; endpoint: string }) {
  const [url, setUrl] = useState("");
  const [clip, setClip] = useState<Omit<ClipInfo, "id"> | null>(null);
  const [checking, setChecking] = useState(false);
  const [playing, setPlaying] = useState(false);
  const { busy, error, setError, send } = useSubmit(onSubmit);

  const preview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!parseClipUrl(url)) {
      setError("Das ist kein gültiger Twitch-Clip-Link. Andere Videolinks werden nicht angenommen.");
      return;
    }
    setChecking(true);
    try {
      setClip((await api<{ clip: Omit<ClipInfo, "id"> }>(endpoint, { method: "POST", json: { url } })).clip);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clip konnte nicht geladen werden.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div>
      <h2 className="font-serif text-2xl text-stone-100">Twitch-Clip einreichen</h2>
      <form onSubmit={preview} className="mt-6">
        <label className="label" htmlFor="cu">Twitch-Clip-Link</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="cu"
            className="field"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setClip(null);
              setError(null);
            }}
            placeholder="https://clips.twitch.tv/…"
            inputMode="url"
            autoComplete="off"
            maxLength={500}
          />
          <button className={`btn shrink-0 ${clip ? "btn-ghost" : "btn-gold"}`} disabled={checking || busy || !url.trim()}>
            {checking ? <Spinner /> : "Clip laden"}
          </button>
        </div>
      </form>
      <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
      {clip && (
        <div className="animate-fade-up mt-5 grid gap-5 rounded-2xl border border-[var(--hairline)] bg-black/35 p-4 sm:grid-cols-[280px_1fr] sm:p-5">
          <ClipThumb clip={clip} onPlay={() => setPlaying(true)} />
          <div className="flex min-w-0 flex-col">
            <p className="text-lg font-semibold break-words text-stone-100">{clip.title}</p>
            <p className="mt-1 text-sm text-stone-400">
              Clip von <span className="text-[var(--color-gold-light)]">{clip.creatorName}</span>
              <br />
              Kanal {clip.broadcasterName}
              {formatDuration(clip.duration) && ` · ${formatDuration(clip.duration)} Min.`}
            </p>
            <button
              type="button"
              className="btn btn-gold mt-5 sm:mt-auto sm:self-start"
              disabled={busy}
              onClick={() => void send({ type: "CLIP", url }, `Danke! Der Clip „${clip.title}“ wurde eingereicht.`, clip)}
            >
              {busy && <Spinner />} Diesen Clip einreichen
            </button>
          </div>
        </div>
      )}
      <ClipPlayerModal clip={playing ? clip : null} onClose={() => setPlaying(false)} />
    </div>
  );
}
