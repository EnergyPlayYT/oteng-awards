// Reveal-State-Machine – rein und deterministisch, damit sie getestet werden kann.
import type { ClipInfo, EventResults, PublicReveal, RevealPosition } from "./types";

export type RevealAction = "start" | "next" | "nextCategory" | "back" | "pause" | "resume";

export class RevealError extends Error {}

export const INITIAL_POSITION: RevealPosition = { categoryIndex: -1, revealedCount: 0, finale: false, paused: false };

export function applyRevealAction(pos: RevealPosition, action: RevealAction, results: EventResults): RevealPosition {
  const cats = results.categories;
  if (cats.length === 0) throw new RevealError("Es gibt keine Kategorien zum Enthüllen.");
  const current = pos.categoryIndex >= 0 ? cats[pos.categoryIndex] : null;
  const total = current?.groups.length ?? 0;

  if (action === "pause") {
    if (pos.paused) throw new RevealError("Die Präsentation ist bereits pausiert.");
    return { ...pos, paused: true };
  }
  if (action === "resume") {
    if (!pos.paused) throw new RevealError("Die Präsentation läuft bereits.");
    return { ...pos, paused: false };
  }
  if (pos.paused) throw new RevealError("Die Präsentation ist pausiert. Bitte zuerst fortsetzen.");

  switch (action) {
    case "start":
      if (pos.categoryIndex !== -1 || pos.finale) throw new RevealError("Der Reveal wurde bereits gestartet.");
      return { ...pos, categoryIndex: 0, revealedCount: 0 };

    case "next":
      if (pos.finale) throw new RevealError("Die Verleihung ist bereits abgeschlossen.");
      if (!current) throw new RevealError("Bitte zuerst den Reveal starten.");
      if (pos.revealedCount >= total)
        throw new RevealError("Alle Platzierungen dieser Kategorie sind enthüllt. Weiter zur nächsten Kategorie.");
      return { ...pos, revealedCount: pos.revealedCount + 1 };

    case "nextCategory":
      if (pos.finale) throw new RevealError("Die Verleihung ist bereits abgeschlossen.");
      if (!current) throw new RevealError("Bitte zuerst den Reveal starten.");
      if (pos.revealedCount < total)
        throw new RevealError(
          `Es sind noch ${total - pos.revealedCount} Platzierung(en) dieser Kategorie nicht enthüllt.`,
        );
      if (pos.categoryIndex >= cats.length - 1) return { ...pos, finale: true };
      return { ...pos, categoryIndex: pos.categoryIndex + 1, revealedCount: 0 };

    case "back":
      if (pos.finale) return { ...pos, finale: false };
      if (pos.categoryIndex === -1) throw new RevealError("Wir sind bereits am Anfang.");
      if (pos.revealedCount > 0) return { ...pos, revealedCount: pos.revealedCount - 1 };
      if (pos.categoryIndex === 0) return { ...pos, categoryIndex: -1 };
      return {
        ...pos,
        categoryIndex: pos.categoryIndex - 1,
        revealedCount: cats[pos.categoryIndex - 1].groups.length,
      };
  }
}

/**
 * Projektion für die öffentliche Bühne. Enthält AUSSCHLIESSLICH bereits enthüllte
 * Informationen – nicht enthüllte Platzierungen und Stimmen verlassen nie den Server.
 */
export function publicReveal(
  pos: RevealPosition & { playingClipId?: string | null },
  results: EventResults,
): PublicReveal {
  const cats = results.categories;
  const winners: PublicReveal["winners"] = [];
  cats.forEach((c, i) => {
    const fullyRevealed =
      pos.finale || i < pos.categoryIndex || (i === pos.categoryIndex && pos.revealedCount >= c.groups.length);
    const winnerGroup = c.groups[c.groups.length - 1];
    if (fullyRevealed && winnerGroup) {
      winners.push({ categoryId: c.id, categoryName: c.name, abbreviation: c.abbreviation, group: winnerGroup });
    }
  });

  const current = !pos.finale && pos.categoryIndex >= 0 ? cats[pos.categoryIndex] : null;
  return {
    paused: pos.paused,
    finale: pos.finale,
    categoryIndex: pos.categoryIndex,
    categoryCount: cats.length,
    category: current
      ? {
          id: current.id,
          type: current.type ?? "CANDIDATE",
          name: current.name,
          abbreviation: current.abbreviation,
          description: current.description,
          totalGroups: current.groups.length,
          revealedCount: pos.revealedCount,
          complete: pos.revealedCount >= current.groups.length,
          revealed: current.groups.slice(0, pos.revealedCount),
        }
      : null,
    playingClip: pos.playingClipId ? findRevealedClip(pos, results, pos.playingClipId) : null,
    winners,
  };
}

/** Liefert den Clip nur, wenn er in der aktuellen Kategorie bereits enthüllt ist. */
export function findRevealedClip(pos: RevealPosition, results: EventResults, clipId: string): ClipInfo | null {
  if (pos.finale || pos.categoryIndex < 0) return null;
  const groups = results.categories[pos.categoryIndex]?.groups.slice(0, pos.revealedCount) ?? [];
  return groups.flatMap((g) => g.clips ?? []).find((c) => c.id === clipId) ?? null;
}
