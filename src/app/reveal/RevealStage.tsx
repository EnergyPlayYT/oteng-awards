"use client";
import "./reveal.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Laurel } from "@/components/Wordmark";
import { useLiveState } from "@/components/useLiveState";
import { ClipEmbed } from "@/components/clips";
import { groupSize, placeTone } from "@/lib/results";
import type { ClipInfo, PlacementGroup, PublicReveal, PublicState } from "@/lib/types";
import { useStageSound } from "./sound";

/**
 * Öffentliche Präsentationsbühne. Rendert auf einer festen 1920×1080-Fläche,
 * die verlustfrei auf jede Fenstergröße skaliert wird (ideal als OBS-Browserquelle).
 * Enthält keinerlei Steuerelemente.
 */
export default function RevealStage() {
  const { state } = useLiveState();
  return <Stage state={state} />;
}

/** Bühne zu einem beliebigen Zustand. `test` kennzeichnet den Testlauf sichtbar. */
export function Stage({ state, test = false }: { state: PublicState | null; test?: boolean }) {
  const scale = useStageScale();
  const sound = useStageSound();

  // ── Erkennen, ob eine Enthüllung LIVE passiert ist (dann Animation abspielen).
  //    Nach einem Reload wird der aktuelle Stand ohne erneute Spannungssequenz gezeigt.
  const pos = state?.reveal?.category ? `${state.reveal.category.id}:${state.reveal.category.revealedCount}` : null;
  const [track, setTrack] = useState<{ pos: string | null; anim: string | null; seeded: boolean }>({
    pos: null,
    anim: null,
    seeded: false,
  });
  if (state && track.pos !== pos) {
    let anim: string | null = null;
    if (track.seeded && track.pos && pos) {
      const [pc, pn] = track.pos.split(":");
      const [cc, cn] = pos.split(":");
      if (pc === cc && Number(cn) === Number(pn) + 1) anim = pos;
    }
    setTrack({ pos, anim, seeded: true });
  } else if (state && !track.seeded) {
    setTrack({ ...track, seeded: true });
  }
  const animating = Boolean(pos && track.anim === pos);

  const reveal = state?.reveal ?? null;
  const spotlight = reveal?.category && reveal.category.revealedCount > 0 ? reveal.category.revealed[reveal.category.revealedCount - 1] : null;
  const isWinner = spotlight?.place === 1;

  // Sound-Hinweise (optional per ?sound=1)
  const lastSound = useRef<string | null>(null);
  useEffect(() => {
    if (!animating || !pos || lastSound.current === pos) return;
    lastSound.current = pos;
    if (isWinner) sound.winner();
    else sound.reveal();
  }, [animating, pos, isWinner, sound]);

  return (
    <div className="stage-viewport">
      <div
        className="stage"
        data-intense={Boolean(isWinner || reveal?.finale)}
        style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <div className="rays-big" />
        <div className="spot" />
        <div className="floor" />
        <StageDust />
        {!state ? null : state.status !== "REVEAL" || !reveal ? (
          <Standby state={state} />
        ) : reveal.finale ? (
          <Finale reveal={reveal} />
        ) : reveal.categoryIndex < 0 || !reveal.category ? (
          <Opening />
        ) : reveal.category.revealedCount === 0 ? (
          <CategoryIntro key={reveal.category.id} reveal={reveal} />
        ) : (
          <Placement key={pos} reveal={reveal} spotlight={spotlight!} animate={animating} />
        )}
        {reveal?.paused && (
          <div className="pause-overlay">
            <StageWordmark size={70} />
            <div className="ornament mt-12 w-[520px]">
              <span>✦</span>
            </div>
            <p className="font-serif mt-10 text-[64px] italic text-stone-200">Kurze Pause</p>
            <p className="stage-eyebrow mt-6 !text-[18px] !tracking-[0.45em]">Gleich geht es weiter</p>
          </div>
        )}
      </div>
      {reveal?.playingClip && !reveal.paused && <StageClip key={reveal.playingClip.id} clip={reveal.playingClip} scale={scale} />}
      {/* Neben, nie über dem Player: Verdeckte Clips startet Twitch nicht */}
      {test && (
        <div
          className="pointer-events-none fixed z-[60] rounded-md border border-sky-300/50 bg-black/80 font-bold tracking-[0.1em] text-sky-200"
          style={{ left: 22 * scale, top: 22 * scale, padding: `${6 * scale}px ${12 * scale}px`, fontSize: 18 * scale }}
        >
          TESTLAUF
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────── Hilfsfunktionen

function useStageScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return scale;
}

function placeLabel(g: PlacementGroup) {
  if (g.place === 1) return groupSize(g) > 1 ? "WINNERS – 1ST PLACE" : "WINNER – 1ST PLACE";
  return `${groupSize(g) > 1 ? "GETEILTER " : ""}${g.place}. PLATZ`;
}

function votesLabel(v: number) {
  return v === 1 ? "STIMME" : "STIMMEN";
}

function toneGradClass(place: number) {
  const t = placeTone(place);
  return t === "gold" ? "gold-text" : t === "silver" ? "silver-text" : t === "bronze" ? "bronze-text" : "text-white";
}

function StageWordmark({ size = 120 }: { size?: number }) {
  return (
    <div className="flex items-center" style={{ gap: size * 0.28 }}>
      <Laurel className="w-auto" height={size * 1.9} />
      <div className="wordmark gold-text text-center" style={{ fontSize: size }}>
        OTENG
        <br />
        <span style={{ letterSpacing: "0.18em" }}>AWARD&apos;S</span>
      </div>
      <Laurel className="w-auto" flip height={size * 1.9} />
    </div>
  );
}

function SmallMark() {
  return <div className="wordmark gold-text text-[26px]">OTENG AWARD&apos;S</div>;
}

function CountUp({ value, delayMs, animate }: { value: number; delayMs: number; animate: boolean }) {
  const [shown, setShown] = useState(animate ? 0 : value);
  useEffect(() => {
    if (!animate) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now() + delayMs;
    const dur = Math.min(1600, 500 + value * 20);
    const step = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - start) / dur));
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, delayMs, animate]);
  return <>{shown}</>;
}

/** Sanfter Goldstaub auf der Bühne (CSS-only, performant). */
function StageDust() {
  const dots = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        left: (i * 47.3) % 100,
        size: 2 + ((i * 7) % 5),
        dur: 14 + ((i * 13) % 16),
        delay: -((i * 3.7) % 20),
        op: 0.25 + ((i * 11) % 50) / 100,
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {dots.map((d, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: `${d.left}%`,
            bottom: -10,
            width: d.size,
            height: d.size,
            borderRadius: 99,
            background: "radial-gradient(circle, #fff3c4, rgba(212,175,55,0))",
            opacity: d.op,
            animation: `dust-rise ${d.dur}s ${d.delay}s linear infinite`,
          }}
        />
      ))}
      <style>{`@keyframes dust-rise{from{transform:translateY(0)}to{transform:translateY(-1150px) translateX(40px)}}`}</style>
    </div>
  );
}

function Burst({ count = 70, delay = 4.5 }: { count?: number; delay?: number }) {
  const parts = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
        const r = 380 + ((i * 53) % 420);
        return {
          x: `${Math.cos(a) * r}px`,
          y: `${Math.sin(a) * r * 0.75}px`,
          s: `${6 + (i % 5) * 3}px`,
          d: `${1.6 + (i % 7) * 0.2}s`,
          delay: `${delay + (i % 4) * 0.05}s`,
        };
      }),
    [count, delay],
  );
  return (
    <div className="burst">
      {parts.map((p, i) => (
        <i key={i} style={{ "--x": p.x, "--y": p.y, "--s": p.s, "--d": p.d, "--delay": p.delay } as React.CSSProperties} />
      ))}
    </div>
  );
}

function ConfettiRain({ count = 46 }: { count?: number }) {
  const parts = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37.7) % 100}%`,
        d: `${7 + (i % 6)}s`,
        delay: `${-((i * 1.3) % 9)}s`,
        o: 0.35 + (i % 5) * 0.12,
      })),
    [count],
  );
  return (
    <div className="confetti-rain pointer-events-none absolute inset-0 overflow-hidden">
      {parts.map((p, i) => (
        <i key={i} style={{ left: p.left, opacity: p.o, "--d": p.d, "--delay": p.delay } as React.CSSProperties} />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────── Szenen

function Standby({ state }: { state: PublicState }) {
  const text =
    state.status === "SETUP"
      ? "Voting startet bald"
      : state.status === "VOTING"
        ? "Das Voting läuft – jetzt abstimmen!"
        : "Die Verleihung beginnt in Kürze";
  return (
    <div className="scene justify-center">
      <p className="stage-eyebrow">The Annual Community Ceremony · {new Date().getFullYear()}</p>
      <div className="mt-14">
        <StageWordmark size={150} />
      </div>
      <div className="ornament mt-16 w-[640px]">
        <span>✦</span>
      </div>
      <p className="font-serif mt-12 text-[72px] italic text-stone-200">{text}</p>
    </div>
  );
}

function Opening() {
  return (
    <div className="scene justify-center">
      <div className="beam" />
      <p className="stage-eyebrow">Live · {new Date().getFullYear()}</p>
      <div className="mt-14">
        <StageWordmark size={170} />
      </div>
      <div className="ornament mt-16 w-[700px]">
        <span>✦</span>
      </div>
      <p className="font-display mt-12 text-[46px] tracking-[0.5em] text-stone-200">THE CEREMONY</p>
      <p className="font-serif mt-6 text-[38px] italic text-stone-400">Willkommen zur Verleihung der Oteng Award&apos;s</p>
    </div>
  );
}

/**
 * Enthüllter Clip in voller Größe. Start und Ende steuert der Admin im Kontrollpanel.
 * Liegt bewusst außerhalb der per transform skalierten Bühne: In verkleinerten Elementen
 * hält Twitch den Player für nicht sichtbar und startet ihn nicht automatisch.
 */
function StageClip({ clip, scale }: { clip: ClipInfo; scale: number }) {
  // Die Vorschau im Kontrollpanel läuft stumm, damit der Ton nicht doppelt zu hören ist
  const [muted, setMuted] = useState<boolean | null>(null);
  useEffect(() => setMuted(new URLSearchParams(window.location.search).has("preview")), []);
  // Nach dem Ende blendet Twitch fremde Clip-Empfehlungen ein. Auf der Bühne steht dann stattdessen das Standbild.
  const [loaded, setLoaded] = useState(false);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (!loaded || !clip.duration) return;
    const t = setTimeout(() => setEnded(true), clip.duration * 1000 + 1500);
    return () => clearTimeout(t);
  }, [loaded, clip.duration]);
  return (
    <div className="stage-clip">
      <div className="stage-clip-frame" style={{ width: 1504 * scale, height: 846 * scale }}>
        {ended ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={clip.thumbnailUrl} alt="" className="animate-fade-in h-full w-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          muted !== null && (
            <ClipEmbed clipId={clip.twitchClipId} title={clip.title} autoplay muted={muted} className="h-full w-full" onLoad={() => setLoaded(true)} />
          )
        )}
      </div>
      <p className="truncate text-center font-semibold text-stone-100" style={{ fontSize: 40 * scale, marginTop: 28 * scale, maxWidth: 1500 * scale }}>{clip.title}</p>
      <p className="text-stone-400" style={{ fontSize: 24 * scale }}>Clip von <span className="text-[var(--color-gold-light)]">{clip.creatorName}</span></p>
    </div>
  );
}

function CategoryIntro({ reveal }: { reveal: PublicReveal }) {
  const c = reveal.category!;
  return (
    <div className="scene justify-center">
      <div className="dim" />
      <div className="beam" style={{ animationDelay: "0.6s" }} />
      <div className="stage-top">
        <SmallMark />
      </div>
      <p className="stage-eyebrow animate-fade-up">
        Kategorie {reveal.categoryIndex + 1} / {reveal.categoryCount}
        {reveal.categoryIndex === reveal.categoryCount - 1 && " · Hauptpreis"}
      </p>
      {c.abbreviation && (
        <p className="font-display animate-fade-up delay-1 mt-8 text-[36px] tracking-[0.4em] text-stone-400">{c.abbreviation}</p>
      )}
      <h1 className="font-display gold-text animate-fade-up delay-2 mt-4 max-w-[1700px] text-center text-[124px] leading-[1.05] tracking-[0.04em]">
        {c.name}
      </h1>
      {c.description && (
        <p className="font-serif animate-fade-up delay-3 mt-8 max-w-[1300px] text-center text-[40px] italic text-stone-300">
          {c.description}
        </p>
      )}
      <div
        className={`mystery animate-fade-up delay-5 mt-16 text-[72px] ${c.type === "CLIP" ? "mystery-clip" : ""}`}
        style={{ width: c.type === "CLIP" ? 338 : 190, height: 190, animationDelay: "1.4s" }}
      >
        ???
      </div>
    </div>
  );
}

const RAIL_MAX = 10;

function Placement({ reveal, spotlight, animate }: { reveal: PublicReveal; spotlight: PlacementGroup; animate: boolean }) {
  const c = reveal.category!;
  const winner = spotlight.place === 1;
  const clips = spotlight.clips?.length ? spotlight.clips : null;
  const multi = groupSize(spotlight) > 1;
  const avatarSize = winner ? (multi ? 280 : 340) : multi ? 230 : 310;
  const tone = placeTone(spotlight.place);
  const others = c.revealed.slice(0, -1).reverse(); // bester bisheriger zuerst
  // Viele Platzierungen: kleinere Leiste, damit sie Platz und Stimmen nie verdeckt
  const rail = others.flatMap((g) => [
    ...g.nominees.map((n) => ({ id: n.id, image: n.avatarUrl, label: n.displayName, place: g.place, votes: g.votes })),
    ...(g.clips ?? []).map((x) => ({ id: x.id, image: x.thumbnailUrl, label: x.title, place: g.place, votes: g.votes })),
  ]);
  const compact = rail.length > 4;
  const seqClass = animate ? `seq ${winner ? "seq-winner" : ""} ${clips ? "seq-clip" : ""}` : "";
  // Clips: erst Platzierung, dann Stimmenzahl – Personen: umgekehrt
  const votesDelay = clips ? (winner ? 8000 : 4600) : winner ? 6400 : 3200;

  return (
    <div className={`scene ${seqClass} tone-${tone}`}>
      {animate && !winner && (
        <>
          <div className="dim" />
          <div className="beam" />
        </>
      )}

      {/* Kopf */}
      <div className="stage-top">
        <SmallMark />
        <p className="stage-eyebrow mt-6 !text-[17px]">
          Kategorie {reveal.categoryIndex + 1} / {reveal.categoryCount}
          {c.abbreviation && ` · ${c.abbreviation}`}
        </p>
        <h2 className="font-display gold-text mt-3 text-[58px] tracking-[0.05em]">{c.name}</h2>
      </div>

      {/* Spotlight */}
      <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: winner ? 232 : 262 }}>
        <div className="relative flex items-start justify-center" style={{ gap: multi ? 90 : 0, perspective: 1200 }}>
          {clips && <ClipSpotlight clips={clips} place={spotlight.place} animate={animate} />}
          {spotlight.nominees.map((n) => (
            <div key={n.id} className="flex flex-col items-center">
              <div className="relative" style={{ width: avatarSize + 12, height: avatarSize + 12 }}>
                {animate && (
                  <div
                    data-seq="mystery"
                    className="mystery absolute inset-0"
                    style={{ fontSize: avatarSize * 0.28, animationDelay: winner ? "3.4s" : "0s" }}
                  >
                    ???
                  </div>
                )}
                <div data-seq="avatar" className="spot-avatar absolute inset-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={n.avatarUrl} alt={n.displayName} width={avatarSize} height={avatarSize} style={{ width: avatarSize, height: avatarSize }} referrerPolicy="no-referrer" />
                </div>
              </div>
              <div
                data-seq="name"
                className={`font-display mt-8 max-w-[900px] truncate text-center ${toneGradClass(spotlight.place)}`}
                style={{ fontSize: winner ? (multi ? 68 : 96) : multi ? 56 : 80, lineHeight: 1.1, letterSpacing: "0.03em" }}
              >
                {n.displayName}
              </div>
            </div>
          ))}
          {winner && animate && <Burst />}
        </div>

        <div data-seq="votes" className={`${clips ? "order-3 mt-3" : "order-2 mt-6"} flex items-baseline gap-4`}>
          <span className="font-display tone-text tabular-nums" style={{ fontSize: winner ? 66 : 54 }}>
            <CountUp value={spotlight.votes} delayMs={votesDelay} animate={animate} />
          </span>
          <span className="text-[26px] font-bold tracking-[0.4em] text-stone-300">{votesLabel(spotlight.votes)}</span>
        </div>

        <div
          data-seq="place"
          className={`font-display ${clips ? "order-2 mt-5" : "order-3 mt-6"} ${toneGradClass(spotlight.place)}`}
          style={{ fontSize: winner ? 54 : 44, letterSpacing: "0.32em" }}
        >
          {placeLabel(spotlight)}
        </div>
      </div>

      {/* Bisherige Platzierungen */}
      {others.length > 0 && (
        <div data-seq="rail" className="absolute inset-x-0 bottom-[40px] flex flex-wrap items-center justify-center px-16" style={{ gap: compact ? 10 : 16 }}>
          {rail.slice(0, RAIL_MAX).map((r) => (
            <div key={r.id} className={`rail-chip ${clips ? "rail-clip" : ""} ${compact ? "rail-compact" : ""} tone-${placeTone(r.place)}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.image} alt="" referrerPolicy="no-referrer" />
              <span className="rail-place font-display tone-text">{r.place}.</span>
              <span className="rail-name truncate font-semibold text-stone-100">{r.label}</span>
              <span className="rail-votes font-semibold text-stone-400">
                {r.votes} {votesLabel(r.votes)}
              </span>
            </div>
          ))}
          {rail.length > RAIL_MAX && <span className="text-[18px] text-stone-400">+ {rail.length - RAIL_MAX} weitere</span>}
        </div>
      )}

      {/* Gewinner-Inszenierung */}
      {winner && (
        <>
          {animate && <ConfettiRainDelayed />}
          {!animate && <ConfettiRain count={30} />}
          <div data-seq="blackout" className="absolute inset-0 z-20 bg-black" />
          <div data-seq="drumroll" className="absolute inset-0 z-30 flex flex-col items-center justify-center">
            <div className="beam" style={{ animationDuration: "2.6s", animationDelay: "0.4s" }} />
            <p className="stage-eyebrow">{c.name}</p>
            <h2
              className="font-display mt-10 text-[110px] tracking-[0.08em]"
              style={{ color: "#f5d76e", textShadow: "0 0 40px rgba(212,175,55,0.55), 0 0 2px #fff3c4" }}
            >
              {"AND THE WINNER IS...".split("").map((ch, i) => (
                <span key={i} className="drum-letter" style={{ animationDelay: `${0.5 + i * 0.07}s` }}>
                  {ch === " " ? " " : ch}
                </span>
              ))}
            </h2>
          </div>
          <div data-seq="flash" className="pointer-events-none absolute inset-0 z-40" style={{ background: "radial-gradient(circle at 50% 45%, #fff6d0, rgba(212,175,55,0.6) 30%, transparent 70%)" }} />
        </>
      )}
    </div>
  );
}

/** Enthüllung eines (oder mehrerer gleichplatzierter) Clips: Bild → Titel → Ersteller. */
function ClipSpotlight({ clips, place, animate }: { clips: ClipInfo[]; place: number; animate: boolean }) {
  const winner = place === 1;
  const n = clips.length;
  const perRow = n <= 3 ? n : Math.ceil(n / 2);
  const gap = n === 1 ? 0 : 56;
  const width = Math.min(n === 1 ? (winner ? 580 : 520) : n === 2 ? 500 : n === 3 ? 420 : 260, (1760 - gap * (perRow - 1)) / perRow);
  const height = Math.round((width * 9) / 16);
  const titleSize = n === 1 ? (winner ? 50 : 44) : n <= 3 ? 32 : 20;
  return (
    <div className="flex flex-wrap items-start justify-center" style={{ columnGap: gap, rowGap: 24, maxWidth: perRow * (width + 12) + gap * (perRow - 1) + 4 }}>
      {clips.map((c) => (
        <div key={c.id} className="flex flex-col items-center" style={{ width: width + 12 }}>
          <div className="relative" style={{ width: width + 12, height: height + 12 }}>
            {animate && (
              <div
                data-seq="mystery"
                className="mystery mystery-clip absolute inset-0"
                style={{ fontSize: height * 0.32, animationDelay: winner ? "3.4s" : "0s" }}
              >
                ???
              </div>
            )}
            <div data-seq="avatar" className="spot-avatar spot-clip absolute inset-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.thumbnailUrl} alt={c.title} style={{ width, height }} referrerPolicy="no-referrer" />
            </div>
          </div>
          <div
            data-seq="name"
            className={`line-clamp-2 mt-6 text-center font-bold break-words ${toneGradClass(place)}`}
            style={{ fontSize: titleSize, lineHeight: 1.15, width: n === 1 ? 1300 : width + 12 }}
          >
            {c.title}
          </div>
          <div data-seq="creator" className="mt-2 max-w-full truncate text-stone-300" style={{ fontSize: n === 1 ? 28 : n <= 3 ? 22 : 16 }}>
            Clip von <span className="text-[var(--color-gold-light)]">{c.creatorName}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function ConfettiRainDelayed() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), 5200);
    return () => clearTimeout(t);
  }, []);
  return on ? <ConfettiRain /> : null;
}

function Finale({ reveal }: { reveal: PublicReveal }) {
  const winners = [...reveal.winners].reverse(); // wichtigste zuerst
  const many = winners.length > 4;
  return (
    <div className="scene justify-center">
      <ConfettiRain />
      <div className="beam" />
      <StageWordmark size={many ? 84 : 104} />
      <p className="font-display gold-text mt-10 text-[50px] tracking-[0.3em]">CONGRATULATIONS TO ALL WINNERS</p>
      <div className="hairline mt-10 w-[900px]" />
      <div className="mt-14 flex max-w-[1800px] flex-wrap items-start justify-center gap-x-14 gap-y-10">
        {winners.map((w, i) => (
          <div key={w.categoryId} className="animate-fade-up flex flex-col items-center tone-gold" style={{ animationDelay: `${0.6 + i * 0.25}s`, width: many ? 260 : 330 }}>
            <p className="stage-eyebrow !text-[15px] !tracking-[0.3em] text-center">{w.abbreviation || w.categoryName}</p>
            <div className="mt-6 flex justify-center gap-3">
              {w.group.clips?.map((x) => (
                <div key={x.id} className="spot-avatar spot-clip" style={{ padding: 4 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={x.thumbnailUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{ width: (many ? 250 : 320) / Math.max(1, groupSize(w.group) * 0.95), height: (many ? 150 : 190) / Math.max(1, groupSize(w.group) * 0.95) }}
                  />
                </div>
              ))}
              {w.group.nominees.map((n) => (
                <div key={n.id} className="spot-avatar" style={{ padding: 4 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={n.avatarUrl} alt="" referrerPolicy="no-referrer" style={{ width: (many ? 150 : 190) / Math.max(1, w.group.nominees.length * 0.7), height: (many ? 150 : 190) / Math.max(1, w.group.nominees.length * 0.7) }} />
                </div>
              ))}
            </div>
            <p className="font-display gold-text mt-6 max-w-full truncate text-center text-[38px]">
              {w.group.clips?.length
                ? w.group.clips.map((x) => x.title).join(" & ")
                : w.group.nominees.map((n) => n.displayName).join(" & ")}
            </p>
            <p className="mt-1 max-w-full truncate text-center text-[20px] text-stone-400">
              {w.group.clips?.length ? `Clip von ${w.group.clips.map((x) => x.creatorName).join(" & ")}` : w.categoryName}
            </p>
            <p className="mt-2 text-[18px] font-semibold tracking-[0.25em] text-stone-300">
              {w.group.votes} {votesLabel(w.group.votes)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
