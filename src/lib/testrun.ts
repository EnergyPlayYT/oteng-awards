// Testlauf im Admin-Bereich: rein, ohne Datenbank und ohne Server-Abhängigkeiten.
// Nutzt dieselbe Ergebnis- und Reveal-Logik wie die echte Verleihung.
import { computeResults, entryCount, isClipCategory } from "./results";
import { applyRevealAction, findRevealedClip, INITIAL_POSITION, publicReveal, RevealError, type RevealAction } from "./reveal";
import type { ClipInfo, ConfigCategory, EventResults, NomineeInfo, PublicState, RevealPosition } from "./types";

export type TestSubmission = {
  id: string;
  status: "NEW" | "ACCEPTED" | "REJECTED";
  title: string;
  detail: string;
  entry:
    | { type: "CATEGORY"; name: string; abbreviation: string | null; description: string | null }
    | { type: "CANDIDATE"; categoryId: string; nominee: NomineeInfo }
    | { type: "CLIP"; clip: ClipInfo };
};

export type TestRun = {
  v: 1;
  version: number;
  categories: ConfigCategory[];
  inbox: TestSubmission[];
  /** Eigene Teststimme: categoryId → Kandidat oder Clip */
  vote: Record<string, string> | null;
  results: EventResults | null;
  reveal: (RevealPosition & { playingClipId: string | null }) | null;
};

/** Echte Clips von Oteng, damit der Player im Test wirklich abspielt. */
export const SAMPLE_CLIP_IDS = [
  "AverageRelatedJamDatSheffy-b7mLXcVNHkrPyqri",
  "YawningSincereEggplantTwitchRaid-r7bxOkvJjIReSjws",
  "BeautifulRockyGaurKreygasm-Ue_3CE10eIdRsnQh",
  "CulturedCrypticChickpeaKappaWealth-kS-rXCdhdP5e8Qcn",
];

function image(w: number, h: number, hue: number, text: string) {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,32%)"/><stop offset="1" stop-color="hsl(${hue + 40},55%,12%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><text x="${w / 2}" y="${h * 0.62}" font-family="Georgia,serif" font-size="${h * 0.38}" fill="#F5D76E" text-anchor="middle">${text}</text></svg>`,
  )}`;
}

export const TEST_AVATAR = image(300, 300, 40, "T");

const samplePeople = (key: string): NomineeInfo[] =>
  ["Anna", "Ben", "Clara", "David"].map((name, i) => ({
    id: `${key}-p${i}`,
    twitchId: `${key}-p${i}`,
    login: `beispiel_${name.toLowerCase()}`,
    displayName: `Beispiel ${name}`,
    avatarUrl: image(300, 300, i * 80 + 20, name[0]),
  }));

export const sampleClips = (): ClipInfo[] =>
  SAMPLE_CLIP_IDS.map((id, i) => ({
    id,
    twitchClipId: id,
    url: `https://clips.twitch.tv/${id}`,
    title: `Beispiel-Clip ${i + 1}`,
    creatorName: "Beispiel",
    broadcasterName: "Oteng77",
    thumbnailUrl: image(480, 270, i * 70 + 30, String(i + 1)),
    duration: i === 0 ? 12 : null,
  }));

const merge = <T extends { id: string }>(own: T[], extra: T[]) => [...own, ...extra.filter((e) => !own.some((o) => o.id === e.id))];
const nextPriority = (cats: ConfigCategory[]) => Math.max(0, ...cats.map((c) => c.priority)) + 1;

/**
 * Übernimmt die echten Kategorien als Kopie. Kategorien mit weniger als zwei Einträgen
 * werden mit Beispielen gefüllt. Es gibt immer eine Kandidaten- und eine Clip-Kategorie.
 */
export function createTestRun(real: ConfigCategory[], clips: ClipInfo[] = sampleClips()): TestRun {
  const categories: ConfigCategory[] = real.map((c) => {
    if (entryCount(c) >= 2) return c;
    return isClipCategory(c) ? { ...c, clips: merge(c.clips ?? [], clips) } : { ...c, nominees: merge(c.nominees, samplePeople(c.id)) };
  });
  if (!categories.some((c) => !isClipCategory(c))) {
    categories.push({
      id: "test-person",
      type: "CANDIDATE",
      name: "Test of the Year",
      abbreviation: "TOTY",
      description: "Beispiel-Kategorie mit Personen.",
      priority: nextPriority(categories),
      nominees: samplePeople("test-person"),
    });
  }
  if (!categories.some(isClipCategory)) {
    categories.push({
      id: "test-clip",
      type: "CLIP",
      name: "Test-Clip of the Year",
      abbreviation: "CLIP",
      description: "Beispiel-Kategorie mit Clips.",
      priority: nextPriority(categories),
      nominees: [],
      clips,
    });
  }
  return { v: 1, version: 1, categories, inbox: [], vote: null, results: null, reveal: null };
}

/** Übernimmt eine Testeinsendung genau einmal, mit denselben Regeln gegen Doppeltes. */
export function acceptTestSubmission(run: TestRun, id: string): TestRun {
  const sub = run.inbox.find((s) => s.id === id);
  if (!sub || sub.status !== "NEW") return run;
  const e = sub.entry;
  let categories: ConfigCategory[];
  if (e.type === "CATEGORY") {
    if (run.categories.some((c) => c.name.toLowerCase() === e.name.toLowerCase())) throw new Error(`Die Kategorie „${e.name}“ gibt es bereits.`);
    const key = `test-${id}`;
    categories = [
      ...run.categories,
      { id: key, type: "CANDIDATE", name: e.name, abbreviation: e.abbreviation, description: e.description, priority: nextPriority(run.categories), nominees: samplePeople(key) },
    ];
  } else if (e.type === "CANDIDATE") {
    const cat = run.categories.find((c) => c.id === e.categoryId);
    if (cat?.nominees.some((n) => n.twitchId === e.nominee.twitchId)) throw new Error(`${e.nominee.displayName} ist in „${cat.name}“ bereits nominiert.`);
    categories = run.categories.map((c) => (c === cat ? { ...c, nominees: [...c.nominees, e.nominee] } : c));
  } else {
    const target = run.categories.find(isClipCategory);
    if (target?.clips?.some((c) => c.twitchClipId === e.clip.twitchClipId)) throw new Error(`Der Clip ist in „${target.name}“ bereits enthalten.`);
    categories = run.categories.map((c) => (c === target ? { ...c, clips: [...(c.clips ?? []), e.clip] } : c));
  }
  return {
    ...run,
    categories,
    vote: null,
    results: null,
    reveal: null,
    inbox: run.inbox.map((s) => (s.id === id ? { ...s, status: "ACCEPTED" } : s)),
  };
}

/** Zählt die eigene Teststimme plus erfundene Stimmen. Mit `tie` teilen sich zwei den ersten Platz. */
export function simulateVotes(run: TestRun, tie: boolean, voters = 40, random = Math.random): TestRun {
  const counts = new Map<string, number>();
  for (const c of run.categories) {
    const keys = (isClipCategory(c) ? (c.clips ?? []) : c.nominees).map((e) => `${c.id}:${e.id}`);
    if (!keys.length) continue;
    const votes = (k: string) => counts.get(k) ?? 0;
    const own = run.vote?.[c.id] && `${c.id}:${run.vote[c.id]}`;
    if (own && keys.includes(own)) counts.set(own, 1);
    for (let i = 0; i < voters; i++) {
      const k = keys[Math.floor(random() * keys.length)];
      counts.set(k, votes(k) + 1);
    }
    if (tie && keys.length > 1) {
      const [first, second] = [...keys].sort((a, b) => votes(b) - votes(a));
      counts.set(second, votes(first));
    }
  }
  return {
    ...run,
    results: computeResults(run.categories, counts, voters + (run.vote ? 1 : 0)),
    reveal: { ...INITIAL_POSITION, playingClipId: null },
  };
}

export function applyTestReveal(run: TestRun, req: { action: RevealAction | "playClip" | "stopClip"; clipId?: string }): TestRun {
  if (!run.results || !run.reveal) throw new RevealError("Es gibt noch kein Testergebnis.");
  if (req.action === "stopClip") return { ...run, reveal: { ...run.reveal, playingClipId: null } };
  if (req.action === "playClip") {
    const clip = findRevealedClip(run.reveal, run.results, req.clipId ?? "");
    if (!clip) throw new RevealError("Dieser Clip ist noch nicht enthüllt.");
    return { ...run, reveal: { ...run.reveal, playingClipId: clip.id } };
  }
  return { ...run, reveal: { ...applyRevealAction(run.reveal, req.action, run.results), playingClipId: null } };
}

/** Öffentlicher Zustand des Tests, mit derselben Projektion wie auf der echten Bühne. */
export function testState(run: TestRun, view: "voting" | "stage"): PublicState {
  const base = { eventId: "testlauf", eventName: "Testlauf", version: run.version };
  if (view === "voting") return { ...base, status: "VOTING", voting: run.categories, reveal: null };
  const live = run.reveal && run.results;
  return { ...base, status: live ? "REVEAL" : "SETUP", voting: null, reveal: live ? publicReveal(run.reveal!, run.results!) : null };
}

/** Kurze Testshow für OBS. Der einzige Clip hat eine bekannte Länge, so bleibt die Schleife planbar. */
export function createAutopilotRun(): TestRun {
  const run = createTestRun([]);
  const categories = run.categories.map((c) => (isClipCategory(c) ? { ...c, clips: sampleClips().slice(0, 1) } : c));
  return simulateVotes({ ...run, categories }, false);
}

/** Nächster Schritt der Testshow und wie lange er stehen bleibt (ms). */
export function autopilotStep(run: TestRun): { run: TestRun; wait: number } {
  const r = run.reveal!;
  const cats = run.results!.categories;
  if (r.finale) return { run: createAutopilotRun(), wait: 5000 };
  if (r.categoryIndex < 0) return { run: applyTestReveal(run, { action: "start" }), wait: 4500 };
  const cat = cats[r.categoryIndex];
  if (r.revealedCount < cat.groups.length) {
    const winner = cat.groups[r.revealedCount].place === 1;
    return { run: applyTestReveal(run, { action: "next" }), wait: winner ? 13_000 : 7000 };
  }
  const clip = cat.groups.at(-1)?.clips?.[0];
  if (clip && !r.playingClipId) return { run: applyTestReveal(run, { action: "playClip", clipId: clip.id }), wait: 16_000 };
  return { run: applyTestReveal(run, { action: "nextCategory" }), wait: r.categoryIndex === cats.length - 1 ? 9000 : 4500 };
}
