// Reine Ergebnislogik – ohne Datenbank, vollständig getestet.
import type { CategoryResult, ClipInfo, ConfigCategory, EventResults, NomineeInfo, PlacementGroup } from "./types";

/**
 * Bildet Platzierungsgruppen. Gleichstand = geteilter Platz (Wettkampf-Rangfolge:
 * 1, 1, 3, …). Es wird keine künstliche Reihenfolge zwischen Gleichplatzierten erfunden;
 * innerhalb einer Gruppe wird nur für die Anzeige alphabetisch sortiert.
 */
function rank<T extends { id: string }>(entries: T[], counts: Map<string, number>, label: (e: T) => string) {
  const byVotes = new Map<number, T[]>();
  for (const n of entries) {
    const v = counts.get(n.id) ?? 0;
    const list = byVotes.get(v) ?? [];
    list.push(n);
    byVotes.set(v, list);
  }
  const voteLevels = [...byVotes.keys()].sort((a, b) => b - a);
  const groups: { place: number; votes: number; members: T[] }[] = [];
  let place = 1;
  for (const votes of voteLevels) {
    const members = byVotes.get(votes)!.sort((a, b) =>
      label(a).localeCompare(label(b), "de", { sensitivity: "base" }),
    );
    groups.push({ place, votes, members });
    place += members.length;
  }
  return groups; // bester Platz zuerst
}

export function rankNominees(nominees: NomineeInfo[], counts: Map<string, number>): PlacementGroup[] {
  return rank(nominees, counts, (n) => n.displayName).map(({ members, ...g }) => ({ ...g, nominees: members }));
}

export function rankClips(clips: ClipInfo[], counts: Map<string, number>): PlacementGroup[] {
  return rank(clips, counts, (c) => c.title).map(({ members, ...g }) => ({ ...g, nominees: [], clips: members }));
}

/** Kategorie-Einträge unabhängig vom Typ. */
export const isClipCategory = (c: { type?: string }) => c.type === "CLIP";
export const entryCount = (c: Pick<ConfigCategory, "type" | "nominees" | "clips">) =>
  isClipCategory(c) ? (c.clips?.length ?? 0) : c.nominees.length;
export const groupSize = (g: PlacementGroup) => g.clips?.length || g.nominees.length;

/** Kategorien: Priorität 1 = wichtigste. Enthüllung startet mit der unwichtigsten. */
export function revealOrder<T extends { priority: number }>(categories: T[]): T[] {
  return [...categories].sort((a, b) => b.priority - a.priority);
}

export function computeResults(
  categories: ConfigCategory[],
  /** key: `${categoryId}:${nomineeId oder clipId}` → Stimmen */
  voteCounts: Map<string, number>,
  totalBallots: number,
): EventResults {
  const out: CategoryResult[] = revealOrder(categories).map((c) => {
    const counts = new Map<string, number>();
    let total = 0;
    const clip = isClipCategory(c);
    for (const n of clip ? (c.clips ?? []) : c.nominees) {
      const v = voteCounts.get(`${c.id}:${n.id}`) ?? 0;
      counts.set(n.id, v);
      total += v;
    }
    return {
      id: c.id,
      type: c.type ?? "CANDIDATE",
      name: c.name,
      abbreviation: c.abbreviation,
      description: c.description,
      priority: c.priority,
      totalVotes: total,
      groups: (clip ? rankClips(c.clips ?? [], counts) : rankNominees(c.nominees, counts)).reverse(), // letzter Platz zuerst
    };
  });
  return { categories: out, totalBallots, computedAt: new Date().toISOString() };
}

export function placeTone(place: number): "gold" | "silver" | "bronze" | "plain" {
  return place === 1 ? "gold" : place === 2 ? "silver" : place === 3 ? "bronze" : "plain";
}
