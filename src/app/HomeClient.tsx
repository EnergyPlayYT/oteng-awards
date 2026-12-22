"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Backdrop } from "@/components/Backdrop";
import { Wordmark, WordmarkInline } from "@/components/Wordmark";
import { api, ApiError, Avatar, ConfirmModal, ErrorNote, GoldTwitchLogo, Spinner, TwitchGlyph } from "@/components/ui";
import { ClipPlayerModal, ClipThumb } from "@/components/clips";
import { isClipCategory } from "@/lib/results";
import { useLiveState } from "@/components/useLiveState";
import { VoteCountdown } from "@/components/VoteCountdown";
import type { VoteCooldown } from "@/lib/cooldown";
import type { ClipInfo, PublicState, PublicVotingCategory } from "@/lib/types";

type Me = {
  user: { twitchId: string; login: string; displayName: string; avatarUrl: string } | null;
  /** true, solange der 24-Stunden-Cooldown läuft */
  hasVoted: boolean;
  cooldown: VoteCooldown | null;
  mockLogin: boolean;
};

const LOGIN_ERRORS: Record<string, string> = {
  config: "Die Twitch-Anmeldung ist noch nicht eingerichtet. Bitte versuche es später erneut.",
  denied: "Die Anmeldung wurde bei Twitch abgebrochen.",
  state: "Die Anmeldung ist abgelaufen oder ungültig. Bitte versuche es erneut.",
  auth: "Die Anmeldung bei Twitch ist fehlgeschlagen. Bitte versuche es erneut.",
  twitch: "Twitch ist gerade nicht erreichbar. Bitte versuche es in einem Moment erneut.",
  rate: "Zu viele Anmeldeversuche. Bitte warte einen Moment.",
};

export default function HomeClient({ channelUrl }: { channelUrl: string }) {
  const { state } = useLiveState();
  const [me, setMe] = useState<Me | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    try {
      setMe(await api<Me>("/api/me"));
    } catch {
      setMe({ user: null, hasVoted: false, cooldown: null, mockLogin: false });
    }
  }, []);

  useEffect(() => {
    void loadMe();
    const p = new URLSearchParams(window.location.search);
    const err = p.get("error");
    if (err) {
      setLoginError(LOGIN_ERRORS[err] ?? LOGIN_ERRORS.auth);
      window.history.replaceState(null, "", "/");
    }
  }, [loadMe]);

  // Beim Statuswechsel (z. B. Votingstart) Nutzerstatus neu laden
  useEffect(() => {
    if (state?.status) void loadMe();
  }, [state?.status, state?.eventId, loadMe]);

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    await loadMe();
  };

  let content: React.ReactNode;
  if (!state || !me) content = <Loading />;
  else if (me.user && me.hasVoted)
    content = (
      <ThankYou
        channelUrl={channelUrl}
        cooldown={state.status === "VOTING" ? me.cooldown : null}
        onExpire={loadMe}
      />
    );
  else if (state.status === "SETUP") content = <Waiting me={me} loginError={loginError} />;
  else if (state.status === "VOTING") {
    content = me.user ? (
      <Voting
        state={state}
        user={me.user}
        onVoted={(r) => {
          const cooldown = (r as { cooldown?: VoteCooldown } | undefined)?.cooldown;
          if (cooldown) setMe({ ...me, hasVoted: true, cooldown });
          else void loadMe();
        }}
        onLogout={logout}
        onAlreadyVoted={loadMe}
      />
    ) : (
      <LoginGate loginError={loginError} mock={me.mockLogin} />
    );
  } else content = <Closed live={state.status === "REVEAL"} channelUrl={channelUrl} />;

  return (
    <>
      <Backdrop />
      <main className="relative z-10 min-h-dvh">{content}</main>
    </>
  );
}

// ───────────────────────────────────────────── Zustände

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-16 text-center">{children}</div>
  );
}

function Loading() {
  return (
    <Center>
      <div className="animate-fade-in text-[var(--color-gold)]">
        <Spinner />
      </div>
    </Center>
  );
}

function LoginButton({ mock }: { mock?: boolean }) {
  return (
    <a href="/api/auth/twitch/login" className="btn btn-twitch">
      <TwitchGlyph size={20} /> Mit Twitch anmelden
      {mock && <span className="ml-1 rounded bg-black/30 px-1.5 py-0.5 text-[0.6rem] tracking-widest">DEV</span>}
    </a>
  );
}

function Waiting({ me, loginError }: { me: Me; loginError: string | null }) {
  return (
    <Center>
      <p className="eyebrow animate-fade-up">The Annual Community Ceremony · {new Date().getFullYear()}</p>
      <div className="animate-fade-up delay-1 mt-8">
        <Wordmark size="xl" />
      </div>
      <div className="ornament animate-fade-up delay-2 mt-12 w-full max-w-md">
        <span className="text-xs">✦</span>
      </div>
      <p className="font-serif animate-fade-up delay-3 mt-8 text-3xl italic text-stone-200 sm:text-5xl">
        Voting startet bald
      </p>
      <p className="animate-fade-up delay-4 mt-4 max-w-md text-sm leading-relaxed text-stone-400">
        Die Nominierungen werden gerade vorbereitet. Diese Seite aktualisiert sich automatisch, sobald die
        Abstimmung eröffnet wird.
      </p>
      <div className="animate-fade-up delay-5 mt-10 flex flex-col items-center gap-6">
        <div className="flex flex-col items-center gap-3">
          <a href="/einreichen" className="btn btn-gold !min-h-14 !px-7 !whitespace-normal">
            <span aria-hidden>✦</span> Nominierungen &amp; Clips einreichen
          </a>
          <span className="max-w-xs text-xs leading-relaxed text-stone-500">
            Schlag Kategorien, Kandidaten und Twitch-Clips vor, solange das Voting noch nicht gestartet ist.
          </span>
        </div>
        {me.user ? (
          <div className="flex items-center gap-3 rounded-full border border-[var(--hairline)] bg-black/40 py-1.5 pl-1.5 pr-5">
            <Avatar src={me.user.avatarUrl} alt="" size={36} />
            <span className="text-sm text-stone-300">
              Angemeldet als <strong className="text-[var(--color-gold-light)]">{me.user.displayName}</strong>
            </span>
          </div>
        ) : (
          <>
            <LoginButton mock={me.mockLogin} />
            <span className="text-xs text-stone-500">Melde dich schon jetzt an, um direkt abstimmen zu können.</span>
          </>
        )}
        <div className="w-full max-w-sm">
          <ErrorNote>{loginError}</ErrorNote>
        </div>
      </div>
    </Center>
  );
}

function LoginGate({ loginError, mock }: { loginError: string | null; mock: boolean }) {
  return (
    <Center>
      <span className="pill live animate-fade-up text-emerald-300">
        <span className="dot" /> Voting geöffnet
      </span>
      <div className="animate-fade-up delay-1 mt-8">
        <Wordmark size="lg" />
      </div>
      <p className="font-serif animate-fade-up delay-2 mt-10 max-w-xl text-2xl italic text-stone-200 sm:text-3xl">
        Deine Stimme entscheidet über die Gewinner des Jahres.
      </p>
      <p className="animate-fade-up delay-3 mt-4 max-w-md text-sm leading-relaxed text-stone-400">
        Melde dich mit deinem Twitch-Account an. Jeder Account kann alle 24 Stunden abstimmen – wir speichern
        nur Benutzername, Profilbild und Twitch-ID.
      </p>
      <div className="animate-fade-up delay-4 mt-10 flex w-full max-w-sm flex-col items-center gap-4">
        <LoginButton mock={mock} />
        <ErrorNote>{loginError}</ErrorNote>
      </div>
    </Center>
  );
}

function Closed({ live, channelUrl }: { live: boolean; channelUrl: string }) {
  return (
    <Center>
      <span className={`pill animate-fade-up ${live ? "live text-red-300" : "text-[var(--color-gold)]"}`}>
        <span className="dot" /> {live ? "Live: Die Verleihung läuft" : "Voting beendet"}
      </span>
      <div className="animate-fade-up delay-1 mt-8">
        <Wordmark size="lg" />
      </div>
      <p className="font-serif animate-fade-up delay-2 mt-10 text-3xl italic text-stone-200 sm:text-4xl">
        {live ? "Die Gewinner werden jetzt enthüllt." : "Die Stimmen sind gezählt."}
      </p>
      <p className="animate-fade-up delay-3 mt-4 max-w-md text-sm leading-relaxed text-stone-400">
        {live
          ? "Schalte jetzt in den Stream ein und erlebe die große Verleihung live."
          : "Die Abstimmung ist geschlossen. Die Ergebnisse werden exklusiv bei der Preisverleihung im Stream enthüllt."}
      </p>
      <div className="animate-fade-up delay-4 mt-10 flex flex-col gap-3 sm:flex-row">
        <a href={channelUrl} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
          <TwitchGlyph size={18} /> Zum Stream
        </a>
        {live && (
          <a href="/reveal" className="btn btn-ghost">
            Live-Bühne öffnen
          </a>
        )}
      </div>
    </Center>
  );
}

function ThankYou({
  channelUrl,
  cooldown,
  onExpire,
}: {
  channelUrl: string;
  cooldown: VoteCooldown | null;
  onExpire: () => void;
}) {
  return (
    <Center>
      <div className="animate-fade-up">
        <WordmarkInline />
      </div>
      <div className="ornament animate-fade-up delay-1 mt-8 w-full max-w-sm">
        <span className="text-xs">✦</span>
      </div>
      <h1 className="font-display gold-text animate-fade-up delay-2 mt-8 max-w-4xl text-4xl leading-tight tracking-wide sm:text-6xl">
        VIELEN DANK FÜR DEINEN VOTE!
      </h1>
      <p className="font-serif animate-fade-up delay-3 mt-6 max-w-xl text-xl italic leading-relaxed text-stone-300 sm:text-2xl">
        Deine Stimme wurde erfolgreich abgegeben. Du hast einen Teil der Oteng Award&apos;s mitgestaltet.
      </p>
      {cooldown && <VoteCountdown remainingMs={cooldown.remainingMs} onExpire={onExpire} />}
      <a
        href={channelUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="twitch-gold animate-fade-up delay-4 mt-14"
        aria-label="Zum Twitch-Kanal von Oteng77"
      >
        <GoldTwitchLogo size={96} />
      </a>
      <p className="eyebrow animate-fade-up delay-5 mt-8">twitch.tv/oteng77</p>
    </Center>
  );
}

// ───────────────────────────────────────────── Voting

type Selections = { selections: Record<string, string>; clipSelections: Record<string, string> };

export function Voting({
  state,
  user,
  onVoted,
  onLogout,
  onAlreadyVoted,
  send = (json) => api("/api/vote", { method: "POST", json }),
}: {
  state: PublicState;
  user: NonNullable<Me["user"]>;
  /** Erhält die Antwort des Servers (enthält den neuen Cooldown). */
  onVoted: (result?: unknown) => void;
  onLogout?: () => void;
  onAlreadyVoted?: () => void;
  /** Überträgt den Stimmzettel. Der Testbereich im Admin speichert ihn nur lokal. */
  send?: (s: Selections) => Promise<unknown>;
}) {
  const categories = useMemo(() => state.voting ?? [], [state.voting]);
  const storageKey = `oa-draft:${state.eventId}:${user.twitchId}`;
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Entwurf lokal sichern, damit ein Reload die Auswahl nicht verliert
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setSelected(JSON.parse(raw));
    } catch {}
  }, [storageKey]);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(selected));
    } catch {}
  }, [selected, storageKey]);

  const valid = useMemo(() => {
    const out: Record<string, string> = {};
    for (const c of categories) {
      const pick = selected[c.id];
      const entries = isClipCategory(c) ? (c.clips ?? []) : c.nominees;
      if (pick && entries.some((n) => n.id === pick)) out[c.id] = pick;
    }
    return out;
  }, [categories, selected]);
  const done = Object.keys(valid).length;
  const complete = categories.length > 0 && done === categories.length;

  const hasClips = categories.some(isClipCategory);

  const choose = (categoryId: string, entryId: string) => setSelected((s) => ({ ...s, [categoryId]: entryId }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      // Personen- und Clip-Stimmen getrennt übertragen
      const pick = (clip: boolean) =>
        Object.fromEntries(categories.filter((c) => isClipCategory(c) === clip && valid[c.id]).map((c) => [c.id, valid[c.id]]));
      const result = await send({ selections: pick(false), clipSelections: pick(true) });
      try {
        localStorage.removeItem(storageKey);
      } catch {}
      setConfirm(false);
      onVoted(result);
    } catch (e) {
      setConfirm(false);
      if (e instanceof ApiError && (e.code === "COOLDOWN" || e.code === "ALREADY_VOTED")) onAlreadyVoted?.();
      else setError(e instanceof Error ? e.message : "Unbekannter Fehler");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-40 pt-6 sm:px-8">
      {/* Kopfzeile */}
      <header className="flex items-center justify-between gap-4">
        <WordmarkInline />
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-semibold text-stone-100">{user.displayName}</div>
            {onLogout && (
              <button onClick={onLogout} className="text-xs text-stone-500 hover:text-[var(--color-gold-light)]">
                Abmelden
              </button>
            )}
          </div>
          <Avatar src={user.avatarUrl} alt={user.displayName} size={44} />
        </div>
      </header>

      <section className="mt-14 text-center sm:mt-20">
        <p className="eyebrow animate-fade-up">Das Voting ist eröffnet</p>
        <h1 className="font-serif animate-fade-up delay-1 mt-5 text-4xl text-stone-100 sm:text-6xl">
          Willkommen, <span className="gold-text font-semibold italic">{user.displayName}</span>
        </h1>
        <p className="animate-fade-up delay-2 mx-auto mt-5 max-w-xl text-[0.95rem] leading-relaxed text-stone-400">
          Wähle in jeder Kategorie genau {hasClips ? "eine Person bzw. einen Clip" : "eine Person"}. Du kannst deine Auswahl bis zum Absenden beliebig ändern.
        </p>
        <div className="animate-fade-up delay-3 mx-auto mt-6 inline-flex items-center gap-2 rounded-full border border-[var(--hairline)] bg-black/40 px-4 py-2 text-xs text-[var(--color-gold-light)]">
          <span aria-hidden>⚜</span> Pro Twitch-Account ist nur <strong>eine</strong> Abstimmung möglich.
        </div>
      </section>

      <div className="mt-16 space-y-20 sm:mt-20 sm:space-y-28">
        {categories.map((c, i) => (
          <CategorySection
            key={c.id}
            index={i}
            total={categories.length}
            category={c}
            selectedId={valid[c.id]}
            onSelect={(nid) => choose(c.id, nid)}
          />
        ))}
      </div>

      {error && (
        <div className="mx-auto mt-12 max-w-lg">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      {/* Absende-Leiste */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="panel mx-auto flex max-w-3xl flex-col items-stretch gap-3 rounded-[26px] p-3 sm:flex-row sm:items-center sm:p-3 sm:pl-6">
          <div className="flex flex-1 items-center gap-4 px-2 sm:px-0">
            <div className="flex gap-1.5">
              {categories.map((c) => (
                <span
                  key={c.id}
                  className={`h-1.5 w-6 rounded-full transition-all duration-500 sm:w-8 ${
                    valid[c.id] ? "bg-[var(--color-gold)] shadow-[0_0_10px_rgba(212,175,55,0.7)]" : "bg-white/10"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-semibold tracking-[0.2em] text-stone-400 uppercase">
              {done}/{categories.length} Kategorien
            </span>
          </div>
          <button className="btn btn-gold sm:min-w-[260px]" disabled={!complete || busy} onClick={() => setConfirm(true)}>
            VOTING ABSENDEN
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirm}
        title="Stimmen endgültig abgeben?"
        confirmLabel="Jetzt endgültig abstimmen"
        busy={busy}
        onConfirm={submit}
        onCancel={() => setConfirm(false)}
        width={560}
      >
        <p>
          Bist du sicher, dass du deine Stimmen endgültig abgeben möchtest? Deine Entscheidung kann anschließend nicht
          mehr geändert werden.
        </p>
        <ul className="mt-5 space-y-2.5">
          {categories.map((c) => {
            const n = c.nominees.find((x) => x.id === valid[c.id]);
            const clip = isClipCategory(c) ? c.clips?.find((x) => x.id === valid[c.id]) : undefined;
            return (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-black/30 px-3 py-2">
                <span className="text-xs tracking-[0.15em] text-stone-400 uppercase">{c.abbreviation || c.name}</span>
                {n && (
                  <span className="flex items-center gap-2 text-sm font-semibold text-[var(--color-gold-light)]">
                    <Avatar src={n.avatarUrl} alt="" size={26} /> {n.displayName}
                  </span>
                )}
                {clip && (
                  <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--color-gold-light)]">
                    <ClipThumb clip={{ ...clip, duration: null }} className="w-12 shrink-0 !rounded-md" />
                    <span className="truncate">{clip.title}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </ConfirmModal>
    </div>
  );
}

function CategorySection({
  index,
  total,
  category,
  selectedId,
  onSelect,
}: {
  index: number;
  total: number;
  category: PublicVotingCategory;
  selectedId?: string;
  onSelect: (entryId: string) => void;
}) {
  const clips = isClipCategory(category);
  return (
    <section aria-labelledby={`cat-${category.id}`}>
      <div className="text-center">
        <p className="eyebrow">
          Kategorie {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          {category.abbreviation && <span className="text-stone-500"> · {category.abbreviation}</span>}
        </p>
        <h2 id={`cat-${category.id}`} className="font-display gold-text mt-4 text-3xl leading-tight tracking-wide sm:text-5xl">
          {category.name}
        </h2>
        {category.description && (
          <p className="font-serif mx-auto mt-4 max-w-2xl text-lg italic text-stone-400 sm:text-xl">{category.description}</p>
        )}
        <div className="hairline mx-auto mt-8 max-w-xs" />
      </div>
      {clips ? (
        <ClipChoices category={category} selectedId={selectedId} onSelect={onSelect} />
      ) : (
      <div
        role="radiogroup"
        aria-labelledby={`cat-${category.id}`}
        className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"
      >
        {category.nominees.map((n) => {
          const sel = selectedId === n.id;
          return (
            <button
              key={n.id}
              role="radio"
              aria-checked={sel}
              aria-label={n.displayName}
              data-selected={sel}
              data-dimmed={Boolean(selectedId) && !sel}
              className="nominee-card"
              onClick={() => onSelect(n.id)}
            >
              {sel && (
                <span className="check-badge" aria-hidden>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2">
                    <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
              <Avatar src={n.avatarUrl} alt={n.displayName} size={116} className="nominee-avatar" />
              <span className="w-full truncate text-[0.95rem] font-bold tracking-wide text-stone-100 sm:text-base">
                {n.displayName}
              </span>
              <span className="-mt-2 text-[0.7rem] tracking-[0.18em] text-stone-500 uppercase">
                {sel ? <span className="text-[var(--color-gold-light)]">Ausgewählt</span> : "Auswählen"}
              </span>
            </button>
          );
        })}
      </div>
      )}
    </section>
  );
}

/** Clip-Karten: Klick auf die Karte wählt aus, der Play-Button öffnet den Twitch-Player. */
function ClipChoices({
  category,
  selectedId,
  onSelect,
}: {
  category: PublicVotingCategory;
  selectedId?: string;
  onSelect: (clipId: string) => void;
}) {
  const [playing, setPlaying] = useState<ClipInfo | null>(null);
  return (
    <>
      <div
        role="radiogroup"
        aria-labelledby={`cat-${category.id}`}
        className="mt-10 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
      >
        {(category.clips ?? []).map((c) => {
          const sel = selectedId === c.id;
          return (
            <div key={c.id} className="nominee-card clip-card" data-selected={sel} data-dimmed={Boolean(selectedId) && !sel}>
              <button
                role="radio"
                aria-checked={sel}
                aria-label={`${c.title}, Clip von ${c.creatorName}`}
                className="clip-select"
                onClick={() => onSelect(c.id)}
              />
              <ClipThumb clip={c} onPlay={() => setPlaying(c)} />
              {sel && (
                <span className="check-badge" aria-hidden>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2">
                    <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
              <div className="flex w-full flex-1 flex-col px-2 pb-1 text-left">
                <span className="line-clamp-2 text-base font-bold text-stone-100">{c.title}</span>
                <span className="mt-1 truncate text-xs text-stone-400">
                  Clip von <span className="text-[var(--color-gold-light)]">{c.creatorName}</span>
                </span>
                <span className="mt-auto pt-3 text-[0.7rem] tracking-[0.18em] text-stone-500 uppercase">
                  {sel ? <span className="text-[var(--color-gold-light)]">Ausgewählt</span> : "Auswählen"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <ClipPlayerModal clip={playing} onClose={() => setPlaying(null)} />
    </>
  );
}
