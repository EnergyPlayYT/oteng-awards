// Reine Ergebnislogik – ohne Datenbank, vollständig getestet.
import type { CategoryResult, ConfigCategory, EventResults, NomineeInfo, PlacementGroup } from "./types";

/**
 * Bildet Platzierungsgruppen. Gleichstand = geteilter Platz (Wettkampf-Rangfolge:
 * 1, 1, 3, …). Es wird keine künstliche Reihenfolge zwischen Gleichplatzierten erfunden;
 * innerhalb einer Gruppe wird nur für die Anzeige alphabetisch sortiert.
 */
export function rankNominees(nominees: NomineeInfo[], counts: Map<string, number>): PlacementGroup[] {
  const byVotes = new Map<number, NomineeInfo[]>();
  for (const n of nominees) {
    const v = counts.get(n.id) ?? 0;
    const list = byVotes.get(v) ?? [];
    list.push(n);
    byVotes.set(v, list);
  }
  const voteLevels = [...byVotes.keys()].sort((a, b) => b - a);
  const groups: PlacementGroup[] = [];
  let place = 1;
  for (const votes of voteLevels) {
    const members = byVotes.get(votes)!.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, "de", { sensitivity: "base" }),
    );
    groups.push({ place, votes, nominees: members });
    place += members.length;
  }
  return groups; // bester Platz zuerst
}

/** Kategorien: Priorität 1 = wichtigste. Enthüllung startet mit der unwichtigsten. */
export function revealOrder<T extends { priority: number }>(categories: T[]): T[] {
  return [...categories].sort((a, b) => b.priority - a.priority);
}

export function computeResults(
  categories: ConfigCategory[],
  /** key: `${categoryId}:${nomineeId}` → Stimmen */
  voteCounts: Map<string, number>,
  totalBallots: number,
): EventResults {
  const out: CategoryResult[] = revealOrder(categories).map((c) => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const n of c.nominees) {
      const v = voteCounts.get(`${c.id}:${n.id}`) ?? 0;
      counts.set(n.id, v);
      total += v;
    }
    return {
      id: c.id,
      name: c.name,
      abbreviation: c.abbreviation,
      description: c.description,
      priority: c.priority,
      totalVotes: total,
      groups: rankNominees(c.nominees, counts).reverse(), // letzter Platz zuerst
    };
  });
  return { categories: out, totalBallots, computedAt: new Date().toISOString() };
}

export function placeTone(place: number): "gold" | "silver" | "bronze" | "plain" {
  return place === 1 ? "gold" : place === 2 ? "silver" : place === 3 ? "bronze" : "plain";
}
