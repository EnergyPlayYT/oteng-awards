import { describe, expect, it } from "vitest";
import { computeResults, rankNominees, revealOrder } from "@/lib/results";
import { applyRevealAction, INITIAL_POSITION, publicReveal, type RevealAction } from "@/lib/reveal";
import type { ConfigCategory, NomineeInfo, RevealPosition } from "@/lib/types";

const n = (id: string): NomineeInfo => ({ id, twitchId: id, login: id, displayName: id.toUpperCase(), avatarUrl: "" });

const categories: ConfigCategory[] = [
  { id: "moty", name: "Mod of the Year", abbreviation: "MOTY", description: null, priority: 1, nominees: [n("a"), n("b"), n("c")] },
  { id: "coty", name: "Chatter of the Year", abbreviation: null, description: null, priority: 2, nominees: [n("a"), n("d")] },
  { id: "clip", name: "Clipper of the Year", abbreviation: null, description: null, priority: 3, nominees: [n("e"), n("f"), n("g"), n("h"), n("i")] },
];

const counts = new Map<string, number>([
  ["moty:a", 10], ["moty:b", 7], ["moty:c", 3],
  ["coty:a", 5], ["coty:d", 5], // Gleichstand an der Spitze
  ["clip:e", 47], ["clip:f", 12], ["clip:g", 12], ["clip:h", 2], // i: 0 Stimmen
]);

describe("rankNominees", () => {
  it("vergibt geteilte Plätze nach Wettkampf-Rangfolge", () => {
    const groups = rankNominees(categories[2].nominees, new Map([["e", 47], ["f", 12], ["g", 12], ["h", 2]]));
    expect(groups.map((g) => [g.place, g.votes, g.nominees.map((x) => x.id)])).toEqual([
      [1, 47, ["e"]],
      [2, 12, ["f", "g"]],
      [4, 2, ["h"]],
      [5, 0, ["i"]],
    ]);
  });
  it("behandelt Gleichstand auf Platz 1 als geteilten Sieg", () => {
    const groups = rankNominees(categories[1].nominees, new Map([["a", 5], ["d", 5]]));
    expect(groups).toHaveLength(1);
    expect(groups[0].place).toBe(1);
    expect(groups[0].nominees).toHaveLength(2);
  });
  it("Nominierte ohne Stimmen erscheinen mit 0", () => {
    const groups = rankNominees([n("x"), n("y")], new Map());
    expect(groups).toEqual([{ place: 1, votes: 0, nominees: [n("x"), n("y")] }]);
  });
});

describe("computeResults / revealOrder", () => {
  const results = computeResults(categories, counts, 20);
  it("kehrt die Priorität um: unwichtigste zuerst, wichtigste zuletzt", () => {
    expect(results.categories.map((c) => c.id)).toEqual(["clip", "coty", "moty"]);
    expect(revealOrder(categories).at(-1)!.id).toBe("moty");
  });
  it("Gruppen innerhalb einer Kategorie: letzter Platz zuerst, Gewinner zuletzt", () => {
    const clip = results.categories[0];
    expect(clip.groups.map((g) => g.place)).toEqual([5, 4, 2, 1]);
    expect(clip.groups.at(-1)!.nominees[0].id).toBe("e");
    expect(clip.totalVotes).toBe(73);
  });
});

describe("Reveal-State-Machine", () => {
  const results = computeResults(categories, counts, 20);
  const run = (actions: RevealAction[], from: RevealPosition = INITIAL_POSITION) =>
    actions.reduce((p, a) => applyRevealAction(p, a, results), from);

  it("durchläuft die komplette Verleihung in der richtigen Reihenfolge", () => {
    let p = run(["start"]);
    expect(p).toMatchObject({ categoryIndex: 0, revealedCount: 0 });
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      p = run(["next"], p);
      seen.push(publicReveal(p, results).category!.revealed.at(-1)!.place);
    }
    expect(seen).toEqual([5, 4, 2, 1]); // Clipper: letzter Platz → Gewinner
    p = run(["nextCategory", "next", "nextCategory", "next", "next", "next", "nextCategory"], p);
    expect(p.finale).toBe(true);
    expect(publicReveal(p, results).winners.map((w) => w.categoryId)).toEqual(["clip", "coty", "moty"]);
  });

  it("verhindert das Überspringen nicht enthüllter Platzierungen", () => {
    const p = run(["start", "next"]);
    expect(() => run(["nextCategory"], p)).toThrow(/nicht enthüllt/);
  });

  it("verhindert mehr Enthüllungen als Platzierungen", () => {
    const p = run(["start", "next", "next", "next", "next"]);
    expect(() => run(["next"], p)).toThrow();
  });

  it("Zurück funktioniert über Kategoriegrenzen und aus dem Finale", () => {
    let p = run(["start", "next", "next", "next", "next", "nextCategory"]);
    p = run(["back"], p);
    expect(p).toMatchObject({ categoryIndex: 0, revealedCount: 4 });
    p = run(["back", "back", "back", "back", "back"], p);
    expect(p.categoryIndex).toBe(-1);
    expect(() => run(["back"], p)).toThrow();
  });

  it("Pause blockiert alle Aktionen außer Fortsetzen", () => {
    const p = run(["start", "pause"]);
    expect(() => run(["next"], p)).toThrow(/pausiert/);
    expect(run(["resume", "next"], p).revealedCount).toBe(1);
  });

  it("öffentliche Projektion enthält niemals nicht enthüllte Daten", () => {
    const p = run(["start", "next"]);
    const pub = publicReveal(p, results);
    const json = JSON.stringify(pub);
    expect(pub.category!.revealed).toHaveLength(1);
    expect(json).not.toContain('"E"'); // Gewinner noch geheim
    expect(json).not.toContain("47");
    expect(pub.winners).toHaveLength(0);
  });
});
