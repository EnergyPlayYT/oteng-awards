"use client";
import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/clip-url";
import type { CategoryType, ClipInfo } from "@/lib/types";
import { Modal } from "./ui";

type ClipData = Omit<ClipInfo, "id">;

/**
 * Offizieller Twitch-Clip-Player. Play, Pause, Spulen, Lautstärke und Vollbild sind die
 * Bedienelemente des eingebetteten Twitch-Players selbst.
 * Twitch verlangt die Angabe der einbettenden Domain (parent).
 */
export function ClipEmbed({
  clipId,
  title,
  autoplay = false,
  muted = false,
  className = "",
  onLoad,
}: {
  clipId: string;
  title: string;
  autoplay?: boolean;
  muted?: boolean;
  className?: string;
  onLoad?: () => void;
}) {
  const [host, setHost] = useState<string | null>(null);
  // Twitch startet die Wiedergabe nur, wenn der Player beim Laden voll sichtbar ist.
  // Deshalb erst die Einblend-Animation (Dialog/Bühne) abwarten.
  useEffect(() => {
    const t = setTimeout(() => setHost(window.location.hostname), autoplay ? 750 : 0);
    return () => clearTimeout(t);
  }, [autoplay]);
  if (!host) return <div className={`bg-black ${className}`} />;
  const q = new URLSearchParams({ clip: clipId, parent: host, autoplay: String(autoplay), muted: String(muted) });
  return (
    <iframe
      key={clipId}
      src={`https://clips.twitch.tv/embed?${q}`}
      title={`Twitch-Clip: ${title}`}
      allow="autoplay; fullscreen"
      onLoad={onLoad}
      className={`border-0 bg-black ${className}`}
    />
  );
}

/** Player im Dialog. Öffnet sich nur nach einem Klick auf „Abspielen“ – erst dann wird Twitch geladen. */
export function ClipPlayerModal({ clip, onClose }: { clip: ClipData | null; onClose: () => void }) {
  return (
    <Modal open={Boolean(clip)} onClose={onClose} width={1000} labelledBy="clip-player-title">
      {clip && (
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="clip-player-title" className="font-serif line-clamp-2 text-xl text-stone-100 sm:text-2xl">
                {clip.title}
              </h2>
              <p className="mt-1 text-xs text-stone-400">
                Clip von <span className="text-[var(--color-gold-light)]">{clip.creatorName}</span> · Kanal {clip.broadcasterName}
              </p>
            </div>
            <button className="icon-btn shrink-0" onClick={onClose} aria-label="Player schließen">✕</button>
          </div>
          <div className="mt-5 aspect-video overflow-hidden rounded-2xl border border-[var(--hairline)] bg-black">
            <ClipEmbed clipId={clip.twitchClipId} title={clip.title} autoplay className="h-full w-full" />
          </div>
          <a
            href={clip.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block text-xs text-stone-400 hover:text-[var(--color-gold-light)]"
          >
            Auf Twitch öffnen ↗
          </a>
        </div>
      )}
    </Modal>
  );
}

/** Vorschaubild mit Dauer und echtem Play-Button. */
export function ClipThumb({ clip, onPlay, className = "" }: { clip: ClipData; onPlay?: () => void; className?: string }) {
  const duration = formatDuration(clip.duration);
  return (
    <div className={`clip-thumb ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={clip.thumbnailUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
      {duration && <span className="clip-duration">{duration}</span>}
      {onPlay && (
        <button
          type="button"
          className="clip-play"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          aria-label={`Clip „${clip.title}“ abspielen`}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z" />
          </svg>
        </button>
      )}
    </div>
  );
}

export function TypeBadge({ type }: { type?: CategoryType }) {
  const clip = type === "CLIP";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[0.62rem] font-bold tracking-[0.18em] uppercase ${
        clip ? "border-violet-300/40 bg-violet-500/10 text-violet-200" : "border-white/10 bg-white/5 text-stone-300"
      }`}
    >
      <span aria-hidden>{clip ? "▶" : "♛"}</span> {clip ? "Clips" : "Kandidaten"}
    </span>
  );
}
