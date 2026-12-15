"use client";
import { useState } from "react";
import { api, ErrorNote, Modal, Spinner } from "@/components/ui";
import { ClipPlayerModal, ClipThumb } from "@/components/clips";
import { parseClipUrl } from "@/lib/clip-url";
import { isClipCategory } from "@/lib/results";
import type { ClipInfo, ConfigCategory } from "@/lib/types";

type Run = (fn: () => Promise<unknown>, okMsg?: string) => Promise<boolean>;

/** Clips einer Clip-Kategorie: abspielen, entfernen, verschieben, per Link hinzufügen. */
export function CategoryClips({
  category,
  categories,
  locked,
  run,
}: {
  category: ConfigCategory;
  categories: ConfigCategory[];
  locked: boolean;
  run: Run;
}) {
  const [playing, setPlaying] = useState<ClipInfo | null>(null);
  const [adding, setAdding] = useState(false);
  const others = categories.filter((c) => isClipCategory(c) && c.id !== category.id);
  const clips = category.clips ?? [];
  const base = `/api/admin/categories/${category.id}/clips`;

  return (
    <>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {clips.map((c) => (
          <ClipTile
            key={c.id}
            clip={c}
            locked={locked}
            targets={others}
            onPlay={() => setPlaying(c)}
            onRemove={() => run(() => api(`${base}/${c.id}`, { method: "DELETE" }), `„${c.title}“ entfernt.`)}
            onMove={(t) =>
              run(
                () => api(`${base}/${c.id}`, { method: "PATCH", json: { targetCategoryId: t.id } }),
                `„${c.title}“ nach „${t.name}“ verschoben.`,
              )
            }
          />
        ))}
        {!locked && (
          <button
            onClick={() => setAdding(true)}
            className="group flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--hairline)] text-[var(--color-gold)] transition hover:border-[var(--color-gold)] hover:bg-[rgba(212,175,55,0.06)]"
            aria-label={`Clip zu ${category.name} hinzufügen`}
          >
            <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--hairline)] text-2xl transition group-hover:scale-110">+</span>
            <span className="text-[0.65rem] font-bold tracking-[0.2em] uppercase">Clip</span>
          </button>
        )}
      </div>
      {locked && clips.length === 0 && <p className="mt-3 text-sm text-stone-500">Keine Clips.</p>}
      <ClipPlayerModal clip={playing} onClose={() => setPlaying(null)} />
      {adding && <AddClip category={category} onClose={() => setAdding(false)} run={run} />}
    </>
  );
}

function ClipTile({
  clip,
  locked,
  targets,
  onPlay,
  onRemove,
  onMove,
}: {
  clip: ClipInfo;
  locked: boolean;
  targets: ConfigCategory[];
  onPlay: () => void;
  onRemove: () => void;
  onMove: (target: ConfigCategory) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex flex-col rounded-2xl border border-white/5 bg-black/35 p-2.5">
      <ClipThumb clip={clip} onPlay={onPlay} />
      <div className="mt-2.5 min-w-0 flex-1 px-1">
        <p className="line-clamp-2 text-sm font-semibold text-stone-100" title={clip.title}>{clip.title}</p>
        <p className="mt-0.5 truncate text-[0.7rem] text-stone-500">
          von {clip.creatorName} · {clip.broadcasterName} ·{" "}
          <a href={clip.url} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--color-gold-light)]">Twitch ↗</a>
        </p>
      </div>
      {!locked && (
        <div className="mt-2.5 flex items-center gap-2">
          {targets.length > 0 && (
            <select
              className="field !min-h-9 !rounded-full !px-3 !py-1 !text-xs"
              value=""
              aria-label={`„${clip.title}“ verschieben`}
              onChange={(e) => {
                const t = targets.find((x) => x.id === e.target.value);
                if (t) onMove(t);
              }}
            >
              <option value="" disabled>Verschieben …</option>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          <button
            onClick={() => (confirm ? onRemove() : setConfirm(true))}
            onBlur={() => setConfirm(false)}
            className={`ml-auto h-9 shrink-0 rounded-full px-3 text-xs transition ${
              confirm ? "bg-red-600 text-white" : "bg-white/5 text-stone-400 hover:bg-red-600/70 hover:text-white"
            }`}
            aria-label={`„${clip.title}“ entfernen`}
          >
            {confirm ? "Entfernen?" : "✕"}
          </button>
        </div>
      )}
    </div>
  );
}

function AddClip({ category, onClose, run }: { category: ConfigCategory; onClose: () => void; run: Run }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const invalid = url.trim().length > 0 && !parseClipUrl(url);
  return (
    <Modal open onClose={busy ? undefined : onClose} labelledBy="add-clip">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!parseClipUrl(url)) return;
          setBusy(true);
          const ok = await run(
            () => api(`/api/admin/categories/${category.id}/clips`, { method: "POST", json: { url } }),
            `Clip zu „${category.name}“ hinzugefügt.`,
          );
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <p className="eyebrow">{category.name}</p>
        <h2 id="add-clip" className="font-display gold-text mt-2 text-2xl tracking-wide">Clip hinzufügen</h2>
        <label className="label mt-6" htmlFor="ac">Twitch-Clip-Link</label>
        <input id="ac" className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://clips.twitch.tv/…" maxLength={500} autoFocus autoComplete="off" />
        <div className="mt-4">
          <ErrorNote>{invalid && "Das ist kein gültiger Twitch-Clip-Link."}</ErrorNote>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Abbrechen</button>
          <button className="btn btn-gold" disabled={busy || !parseClipUrl(url)}>
            {busy && <Spinner />} Hinzufügen
          </button>
        </div>
      </form>
    </Modal>
  );
}
