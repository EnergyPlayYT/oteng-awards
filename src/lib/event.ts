import "server-only";
import { Prisma, type EventStatus } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { computeResults, entryCount, isClipCategory } from "./results";
import { applyRevealAction, findRevealedClip, publicReveal, RevealError, type RevealAction } from "./reveal";
import type { CategoryType, ClipInfo, ConfigCategory, EventResults, FrozenConfig, PublicState, RevealPosition } from "./types";
import { notifyChange } from "./realtime";
import { formatCountdown, VOTE_COOLDOWN_MS, type VoteCooldown } from "./cooldown";

export type Tx = Prisma.TransactionClient;

const DEFAULT_CATEGORIES = [
  { name: "Mod of the Year", abbreviation: "MOTY", description: "Der Hauptpreis: der Moderator, der die Community das ganze Jahr zusammengehalten hat." },
  { name: "Chatter of the Year", abbreviation: "COTY", description: "Die Stimme des Chats – präsent, witzig, unvergesslich." },
  { name: "Clipper of the Year", abbreviation: "CLOTY", description: "Wer hat die legendärsten Momente des Jahres festgehalten?" },
];

// ------------------------------------------------------------------ Event laden

/** Das aktuelle Event ist das zuletzt erstellte. Beim allerersten Aufruf wird es angelegt. */
export async function getCurrentEvent() {
  const existing = await prisma.votingEvent.findFirst({ orderBy: { createdAt: "desc" } });
  if (existing) return existing;
  // idempotent auch bei parallelen Erstaufrufen
  return prisma.votingEvent.upsert({
    where: { id: "initial" },
    update: {},
    create: {
      id: "initial",
      categories: { create: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, priority: i + 1 })) },
    },
  });
}

/**
 * Sperrt die Event-Zeile für die Dauer der Transaktion. Alle Konfigurations-,
 * Status- und Vote-Operationen laufen dadurch serialisiert – kein Rennen zwischen
 * „Voting beenden“ und gleichzeitig eintreffenden Stimmen.
 */
export async function lockEvent(tx: Tx, eventId: string, mode: "UPDATE" | "SHARE" = "UPDATE") {
  const rows =
    mode === "UPDATE"
      ? await tx.$queryRaw<{ id: string; status: EventStatus }[]>`SELECT id, status FROM "VotingEvent" WHERE id = ${eventId} FOR UPDATE`
      : await tx.$queryRaw<{ id: string; status: EventStatus }[]>`SELECT id, status FROM "VotingEvent" WHERE id = ${eventId} FOR SHARE`;
  if (!rows[0]) throw new HttpError(404, "Event nicht gefunden.");
  return rows[0];
}

async function bump(tx: Tx, eventId: string, data: Prisma.VotingEventUpdateInput = {}) {
  await tx.votingEvent.update({ where: { id: eventId }, data: { ...data, version: { increment: 1 } } });
}

/** Führt eine Konfigurationsänderung aus – nur in der Setup-Phase (serverseitig erzwungen). */
export async function withSetupLock<T>(fn: (tx: Tx, eventId: string) => Promise<T>): Promise<T> {
  const event = await getCurrentEvent();
  const result = await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status !== "SETUP") {
      throw new HttpError(423, "Das Voting wurde bereits gestartet. Die Konfiguration ist eingefroren.", "LOCKED");
    }
    const r = await fn(tx, event.id);
    await bump(tx, event.id);
    return r;
  });
  notifyChange();
  return result;
}

// ------------------------------------------------------------------ Kategorien

export type CategoryInput = { name: string; abbreviation?: string | null; description?: string | null };

/** Legt eine Kategorie am Ende der Prioritätenliste an. */
export async function insertCategory(tx: Tx, eventId: string, input: CategoryInput & { type: CategoryType }) {
  const max = await tx.category.aggregate({ where: { eventId }, _max: { priority: true } });
  return tx.category.create({
    data: {
      eventId,
      type: input.type,
      name: input.name,
      abbreviation: input.abbreviation || null,
      description: input.description || null,
      priority: (max._max.priority ?? 0) + 1,
    },
  });
}

/** Lädt eine Kategorie des Events und prüft ihren Typ. */
export async function requireCategory(tx: Tx, eventId: string, id: string, type?: CategoryType) {
  const cat = await tx.category.findFirst({ where: { id, eventId } });
  if (!cat) throw new HttpError(404, "Kategorie nicht gefunden.");
  if (type && cat.type !== type) {
    throw new HttpError(
      400,
      type === "CLIP"
        ? `„${cat.name}“ ist keine Clip-Kategorie.`
        : `„${cat.name}“ ist eine Clip-Kategorie und nimmt keine Kandidaten auf.`,
      "WRONG_TYPE",
    );
  }
  return cat;
}

export function createCategory(input: CategoryInput & { type: CategoryType }) {
  return withSetupLock((tx, eventId) => insertCategory(tx, eventId, input));
}

export function updateCategory(id: string, input: CategoryInput) {
  return withSetupLock(async (tx, eventId) => {
    const cat = await tx.category.findFirst({ where: { id, eventId } });
    if (!cat) throw new HttpError(404, "Kategorie nicht gefunden.");
    return tx.category.update({
      where: { id },
      data: { name: input.name, abbreviation: input.abbreviation || null, description: input.description || null },
    });
  });
}

export function deleteCategory(id: string) {
  return withSetupLock(async (tx, eventId) => {
    const cat = await tx.category.findFirst({ where: { id, eventId } });
    if (!cat) throw new HttpError(404, "Kategorie nicht gefunden.");
    await tx.category.delete({ where: { id } });
    await normalizePriorities(tx, eventId);
  });
}

async function normalizePriorities(tx: Tx, eventId: string, order?: string[]) {
  const cats = await tx.category.findMany({ where: { eventId }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }] });
  const ids = order ?? cats.map((c) => c.id);
  for (let i = 0; i < ids.length; i++) {
    await tx.category.update({ where: { id: ids[i] }, data: { priority: i + 1 } });
  }
}

/** order: Kategorie-IDs von wichtigster (oben) zu unwichtigster (unten). */
export function reorderCategories(order: string[]) {
  return withSetupLock(async (tx, eventId) => {
    const cats = await tx.category.findMany({ where: { eventId }, select: { id: true } });
    const existing = new Set(cats.map((c) => c.id));
    if (order.length !== existing.size || new Set(order).size !== order.length || !order.every((id) => existing.has(id))) {
      throw new HttpError(400, "Die Reihenfolge muss jede Kategorie genau einmal enthalten.");
    }
    await normalizePriorities(tx, eventId, order);
  });
}

// ------------------------------------------------------------------ Kandidaten

type ProfileInput = { twitchId: string; login: string; displayName: string; avatarUrl: string };

/** Nominiert einen Twitch-Nutzer. created=false, wenn er in der Kategorie schon nominiert ist. */
export async function insertNominee(tx: Tx, eventId: string, categoryId: string, profile: ProfileInput) {
  await requireCategory(tx, eventId, categoryId, "CANDIDATE");
  const nominee = await tx.nominee.upsert({
    where: { twitchId: profile.twitchId },
    update: { login: profile.login, displayName: profile.displayName, avatarUrl: profile.avatarUrl },
    create: profile,
  });
  const ins = await tx.categoryNominee.createMany({ data: [{ categoryId, nomineeId: nominee.id }], skipDuplicates: true });
  return { nominee, created: ins.count === 1 };
}

export function addNominee(categoryId: string, profile: ProfileInput) {
  return withSetupLock(async (tx, eventId) => {
    const { nominee, created } = await insertNominee(tx, eventId, categoryId, profile);
    if (!created) throw new HttpError(409, `${nominee.displayName} ist in dieser Kategorie bereits nominiert.`, "DUPLICATE");
    return nominee;
  });
}

export function removeNominee(categoryId: string, nomineeId: string) {
  return withSetupLock(async (tx, eventId) => {
    const cat = await tx.category.findFirst({ where: { id: categoryId, eventId } });
    if (!cat) throw new HttpError(404, "Kategorie nicht gefunden.");
    const del = await tx.categoryNominee.deleteMany({ where: { categoryId, nomineeId } });
    if (del.count === 0) throw new HttpError(404, "Kandidat ist in dieser Kategorie nicht nominiert.");
  });
}

// ------------------------------------------------------------------ Clips

export const toClipInfo = (c: ClipInfo): ClipInfo => ({
  id: c.id,
  twitchClipId: c.twitchClipId,
  url: c.url,
  title: c.title,
  creatorName: c.creatorName,
  broadcasterName: c.broadcasterName,
  thumbnailUrl: c.thumbnailUrl,
  duration: c.duration,
});

/** Speichert die von Twitch geladenen Clip-Daten (ein Datensatz je Twitch-Clip). */
export function upsertClip(tx: Tx, clip: Omit<ClipInfo, "id">) {
  const { twitchClipId, ...rest } = clip;
  return tx.clip.upsert({ where: { twitchClipId }, update: rest, create: clip });
}

/** Nimmt einen Clip in eine Clip-Kategorie auf. false, wenn er dort schon vorhanden ist. */
export async function insertCategoryClip(tx: Tx, eventId: string, categoryId: string, clipId: string) {
  await requireCategory(tx, eventId, categoryId, "CLIP");
  const ins = await tx.categoryClip.createMany({ data: [{ categoryId, clipId }], skipDuplicates: true });
  return ins.count === 1;
}

export function addClip(categoryId: string, clip: Omit<ClipInfo, "id">) {
  return withSetupLock(async (tx, eventId) => {
    const row = await upsertClip(tx, clip);
    if (!(await insertCategoryClip(tx, eventId, categoryId, row.id))) {
      throw new HttpError(409, "Dieser Clip ist in der Kategorie bereits vorhanden.", "DUPLICATE");
    }
    return toClipInfo(row);
  });
}

async function detachClip(tx: Tx, eventId: string, categoryId: string, clipId: string) {
  await requireCategory(tx, eventId, categoryId, "CLIP");
  const del = await tx.categoryClip.deleteMany({ where: { categoryId, clipId } });
  if (del.count === 0) throw new HttpError(404, "Der Clip ist in dieser Kategorie nicht vorhanden.");
}

export function removeClip(categoryId: string, clipId: string) {
  return withSetupLock((tx, eventId) => detachClip(tx, eventId, categoryId, clipId));
}

export function moveClip(categoryId: string, clipId: string, targetCategoryId: string) {
  return withSetupLock(async (tx, eventId) => {
    if (categoryId === targetCategoryId) throw new HttpError(400, "Der Clip befindet sich bereits in dieser Kategorie.");
    await detachClip(tx, eventId, categoryId, clipId);
    if (!(await insertCategoryClip(tx, eventId, targetCategoryId, clipId))) {
      throw new HttpError(409, "Der Clip ist in der Zielkategorie bereits vorhanden.", "DUPLICATE");
    }
  });
}

// ------------------------------------------------------------------ Lebenszyklus

async function loadConfig(tx: Tx, eventId: string): Promise<ConfigCategory[]> {
  const cats = await tx.category.findMany({
    where: { eventId },
    orderBy: { priority: "asc" },
    include: {
      nominees: { include: { nominee: true }, orderBy: { addedAt: "asc" } },
      clips: { include: { clip: true }, orderBy: { addedAt: "asc" } },
    },
  });
  return cats.map((c) => ({
    id: c.id,
    type: c.type,
    name: c.name,
    abbreviation: c.abbreviation,
    description: c.description,
    priority: c.priority,
    nominees: c.nominees.map(({ nominee: n }) => ({
      id: n.id,
      twitchId: n.twitchId,
      login: n.login,
      displayName: n.displayName,
      avatarUrl: n.avatarUrl,
    })),
    clips: c.clips.map(({ clip }) => toClipInfo(clip)),
  }));
}

export async function startVoting() {
  const event = await getCurrentEvent();
  await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status !== "SETUP") throw new HttpError(409, "Das Voting wurde bereits gestartet.");
    const categories = await loadConfig(tx, event.id);
    if (categories.length === 0) throw new HttpError(400, "Lege mindestens eine Kategorie an.");
    const empty = categories.filter((c) => entryCount(c) === 0);
    if (empty.length) {
      throw new HttpError(400, `Folgende Kategorien haben keine Kandidaten bzw. Clips: ${empty.map((c) => c.name).join(", ")}`);
    }
    const config: FrozenConfig = { categories, frozenAt: new Date().toISOString() };
    await bump(tx, event.id, { status: "VOTING", startedAt: new Date(), config: config as unknown as Prisma.InputJsonValue });
  });
  notifyChange();
}

/** Zählt Kandidaten- und Clip-Stimmen. key: `${categoryId}:${nomineeId oder clipId}` */
async function countVotes(tx: Tx, eventId: string) {
  const votes = await tx.vote.groupBy({ by: ["categoryId", "nomineeId"], where: { eventId }, _count: { _all: true } });
  const clipVotes = await tx.clipVote.groupBy({ by: ["categoryId", "clipId"], where: { eventId }, _count: { _all: true } });
  return new Map<string, number>([
    ...votes.map((g) => [`${g.categoryId}:${g.nomineeId}`, g._count._all] as const),
    ...clipVotes.map((g) => [`${g.categoryId}:${g.clipId}`, g._count._all] as const),
  ]);
}

export async function endVoting() {
  const event = await getCurrentEvent();
  await prisma.$transaction(
    async (tx) => {
      const locked = await lockEvent(tx, event.id);
      if (locked.status !== "VOTING") throw new HttpError(409, "Das Voting läuft nicht.");
      const fresh = await tx.votingEvent.findUniqueOrThrow({ where: { id: event.id } });
      const config = fresh.config as unknown as FrozenConfig;
      const counts = await countVotes(tx, event.id);
      const totalBallots = await tx.ballot.count({ where: { eventId: event.id } });
      const results = computeResults(config.categories, counts, totalBallots);
      await bump(tx, event.id, {
        status: "CLOSED",
        endedAt: new Date(),
        results: results as unknown as Prisma.InputJsonValue,
      });
    },
    { timeout: 20_000 },
  );
  notifyChange();
}

export async function enterRevealMode() {
  const event = await getCurrentEvent();
  await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status === "REVEAL") return;
    if (locked.status !== "CLOSED") throw new HttpError(409, "Der Reveal-Modus ist erst nach dem Votingende möglich.");
    await tx.revealState.upsert({ where: { eventId: event.id }, update: {}, create: { eventId: event.id } });
    await bump(tx, event.id, { status: "REVEAL" });
  });
  notifyChange();
}

export async function revealAction(action: RevealAction, expected?: Pick<RevealPosition, "categoryIndex" | "revealedCount" | "finale">) {
  const event = await getCurrentEvent();
  const pos = await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status !== "REVEAL") throw new HttpError(409, "Der Reveal-Modus ist nicht aktiv.");
    const fresh = await tx.votingEvent.findUniqueOrThrow({ where: { id: event.id }, include: { reveal: true } });
    const state = fresh.reveal;
    if (!state) throw new HttpError(500, "Reveal-Zustand fehlt.");
    // Schutz gegen Doppelklicks / veraltete Steuerpulte: Aktion nur auf erwartetem Stand
    if (
      expected &&
      (expected.categoryIndex !== state.categoryIndex ||
        expected.revealedCount !== state.revealedCount ||
        expected.finale !== state.finale)
    ) {
      throw new HttpError(409, "Der Reveal-Stand hat sich inzwischen geändert. Ansicht wurde aktualisiert.", "STALE");
    }
    let next: RevealPosition;
    try {
      next = applyRevealAction(state, action, fresh.results as unknown as EventResults);
    } catch (e) {
      if (e instanceof RevealError) throw new HttpError(409, e.message, "REVEAL_RULE");
      throw e;
    }
    // Jede Reveal-Aktion (auch Pause) beendet einen laufenden Clip
    await tx.revealState.update({ where: { eventId: event.id }, data: { ...next, playingClipId: null } });
    await bump(tx, event.id);
    return next;
  });
  notifyChange();
  return pos;
}

/** Startet (clipId) oder beendet (null) die Wiedergabe eines bereits enthüllten Clips auf der Bühne. */
export async function setStageClip(clipId: string | null) {
  const event = await getCurrentEvent();
  await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status !== "REVEAL") throw new HttpError(409, "Der Reveal-Modus ist nicht aktiv.");
    const fresh = await tx.votingEvent.findUniqueOrThrow({ where: { id: event.id }, include: { reveal: true } });
    if (!fresh.reveal) throw new HttpError(500, "Reveal-Zustand fehlt.");
    if (clipId) {
      if (fresh.reveal.paused) throw new HttpError(409, "Die Präsentation ist pausiert. Bitte zuerst fortsetzen.", "REVEAL_RULE");
      if (!findRevealedClip(fresh.reveal, fresh.results as unknown as EventResults, clipId)) {
        throw new HttpError(409, "Dieser Clip ist noch nicht enthüllt.", "REVEAL_RULE");
      }
    }
    await tx.revealState.update({ where: { eventId: event.id }, data: { playingClipId: clipId } });
    await bump(tx, event.id);
  });
  notifyChange();
}

/** Legt ein neues Event an (z. B. für das nächste Jahr). Kategorien und Kandidaten werden übernommen. */
export async function createNextEvent() {
  const event = await getCurrentEvent();
  const created = await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status !== "REVEAL") throw new HttpError(409, "Ein neues Event kann erst nach der Verleihung angelegt werden.");
    const reveal = await tx.revealState.findUnique({ where: { eventId: event.id } });
    if (!reveal?.finale) throw new HttpError(409, "Bitte zuerst die Verleihung bis zum Abschluss durchführen.");
    const categories = await loadConfig(tx, event.id);
    const next = await tx.votingEvent.create({ data: { name: event.name, version: event.version + 1 } });
    for (const c of categories) {
      await tx.category.create({
        data: {
          eventId: next.id,
          type: c.type,
          name: c.name,
          abbreviation: c.abbreviation,
          description: c.description,
          priority: c.priority,
          nominees: { create: c.nominees.map((n) => ({ nomineeId: n.id })) },
          clips: { create: (c.clips ?? []).map((x) => ({ clipId: x.id })) },
        },
      });
    }
    return next;
  });
  notifyChange();
  return created;
}

// ------------------------------------------------------------------ Abstimmen

/**
 * selections: Kandidaten-Kategorie → Kandidat, clipSelections: Clip-Kategorie → Clip.
 * Beide Arten sind von der API bis zur Datenbank getrennt und können nicht verwechselt werden.
 */
export async function submitBallot(
  user: { id: string; twitchId: string },
  selections: Record<string, string>,
  clipSelections: Record<string, string> = {},
): Promise<VoteCooldown> {
  const event = await getCurrentEvent();
  try {
    return await prisma.$transaction(
      async (tx) => {
        const locked = await lockEvent(tx, event.id, "SHARE");
        if (locked.status !== "VOTING") throw new HttpError(409, "Das Voting ist nicht (mehr) geöffnet.", "CLOSED");
        const fresh = await tx.votingEvent.findUniqueOrThrow({ where: { id: event.id }, select: { config: true } });
        const config = fresh.config as unknown as FrozenConfig;

        // Vollständigkeit + Gültigkeit serverseitig prüfen
        const clipCats = config.categories.filter(isClipCategory);
        const personCats = config.categories.filter((c) => !isClipCategory(c));
        if (Object.keys(selections).length !== personCats.length || Object.keys(clipSelections).length !== clipCats.length) {
          throw new HttpError(400, "Bitte stimme in jeder Kategorie genau einmal ab.");
        }
        for (const c of config.categories) {
          const clip = isClipCategory(c);
          const pick = (clip ? clipSelections : selections)[c.id];
          if (!pick || !(clip ? (c.clips ?? []) : c.nominees).some((n) => n.id === pick)) {
            throw new HttpError(400, `Ungültige Auswahl in der Kategorie „${c.name}“.`);
          }
        }

        // Cooldown prüfen und setzen in EINER Anweisung, mit der Uhr der Datenbank.
        // Gibt es schon einen Eintrag, wird er nur überschrieben, wenn er mindestens
        // 24 Stunden alt ist. Parallele Anfragen warten auf die Zeilensperre und
        // sehen danach den neuen Zeitstempel, also kommt höchstens eine durch.
        const secs = cooldownSeconds();
        const claimed = await tx.$queryRaw<{ ok: number }[]>`
          INSERT INTO "VoteCooldown" ("eventId", "voterTwitchId", "lastVoteAt")
          VALUES (${event.id}, ${user.twitchId}, now() AT TIME ZONE 'UTC')
          ON CONFLICT ("eventId", "voterTwitchId") DO UPDATE SET "lastVoteAt" = EXCLUDED."lastVoteAt"
          WHERE "VoteCooldown"."lastVoteAt" <= (now() AT TIME ZONE 'UTC') - ${secs}::int * interval '1 second'
          RETURNING 1 AS ok`;
        if (claimed.length === 0) {
          const cd = await readCooldown(tx, event.id, user.twitchId);
          throw new HttpError(
            409,
            `Du hast bereits abgestimmt. Nächster Vote in ${formatCountdown(cd?.remainingMs ?? 0)}.`,
            "COOLDOWN",
            { cooldown: cd },
          );
        }

        const ballot = await tx.ballot.create({
          data: { eventId: event.id, userId: user.id, voterTwitchId: user.twitchId },
        });
        const base = { ballotId: ballot.id, eventId: event.id, voterTwitchId: user.twitchId };
        await tx.vote.createMany({
          data: personCats.map((c) => ({ ...base, categoryId: c.id, nomineeId: selections[c.id] })),
        });
        await tx.clipVote.createMany({
          data: clipCats.map((c) => ({ ...base, categoryId: c.id, clipId: clipSelections[c.id] })),
        });
        return { remainingMs: secs * 1000, nextVoteAt: new Date(Date.now() + secs * 1000).toISOString() };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 },
    );
  } catch (e) {
    // Gleichzeitiges erstes Anlegen derselben Zeile (Primärschlüssel)
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new HttpError(409, "Du hast bereits abgestimmt.", "COOLDOWN");
    }
    throw e;
  }
}

/**
 * 24 Stunden. Nur lokal (nicht in Produktion) lässt sich die Dauer zum Testen
 * über VOTE_COOLDOWN_SECONDS verkürzen.
 */
function cooldownSeconds() {
  const dev = process.env.NODE_ENV !== "production" ? Number(process.env.VOTE_COOLDOWN_SECONDS) : NaN;
  return Number.isInteger(dev) && dev > 0 ? dev : VOTE_COOLDOWN_MS / 1000;
}

/** Verbleibender Cooldown, gerechnet mit der Uhr der Datenbank. null = darf abstimmen. */
async function readCooldown(db: Tx, eventId: string, twitchId: string): Promise<VoteCooldown | null> {
  const secs = cooldownSeconds();
  const rows = await db.$queryRaw<{ remaining: number; next: Date }[]>`
    SELECT EXTRACT(EPOCH FROM ("lastVoteAt" + ${secs}::int * interval '1 second' - (now() AT TIME ZONE 'UTC')))::float8 * 1000 AS remaining,
           "lastVoteAt" + ${secs}::int * interval '1 second' AS next
    FROM "VoteCooldown" WHERE "eventId" = ${eventId} AND "voterTwitchId" = ${twitchId}`;
  const r = rows[0];
  if (!r || r.remaining <= 0) return null;
  return { remainingMs: Math.ceil(r.remaining), nextVoteAt: new Date(r.next).toISOString() };
}

/** Cooldown des Nutzers im aktuellen Event (an die Twitch-ID gebunden). */
export async function getVoteCooldown(twitchId: string) {
  const event = await getCurrentEvent();
  return readCooldown(prisma as unknown as Tx, event.id, twitchId);
}

// ------------------------------------------------------------------ Lesesichten

/** Öffentlicher Zustand: niemals Stimmenzahlen außer bereits enthüllten. */
export async function getPublicState(): Promise<PublicState> {
  const event = await getCurrentEvent();
  const full = await prisma.votingEvent.findUniqueOrThrow({ where: { id: event.id }, include: { reveal: true } });
  const config = full.config as unknown as FrozenConfig | null;
  return {
    eventId: full.id,
    eventName: full.name,
    status: full.status,
    version: full.version,
    voting:
      full.status === "VOTING" && config
        ? config.categories.map(({ priority: _p, ...c }) => c)
        : null,
    reveal:
      full.status === "REVEAL" && full.reveal && full.results
        ? publicReveal(full.reveal, full.results as unknown as EventResults)
        : null,
  };
}

export async function getVersion() {
  const e = await prisma.votingEvent.findFirst({ orderBy: { createdAt: "desc" }, select: { id: true, version: true } });
  return e ? `${e.id}:${e.version}` : "none";
}

/** Vollständige Admin-Sicht (nur für authentifizierte Admins!). */
export async function getAdminOverview() {
  const event = await getCurrentEvent();
  const full = await prisma.votingEvent.findUniqueOrThrow({ where: { id: event.id }, include: { reveal: true } });
  const categories = await loadConfig(prisma as unknown as Tx, event.id);
  const ballots = await prisma.ballot.count({ where: { eventId: event.id } });
  const users = await prisma.user.count();

  let liveCounts: Record<string, number> | null = null;
  if (full.status === "VOTING") {
    liveCounts = Object.fromEntries(await countVotes(prisma as unknown as Tx, event.id));
  }
  // Offene Einsendungen; mehrfach vorgeschlagene Kandidaten zählen einmal (wie in der Übersicht)
  const open = await prisma.submission.findMany({
    where: { eventId: event.id, status: "NEW" },
    select: { id: true, type: true, categoryId: true, categoryName: true, candidateTwitchId: true },
  });
  const openSubmissions = new Set(
    open.map((s) => (s.type === "CANDIDATE" ? `${s.categoryId ?? s.categoryName}:${s.candidateTwitchId}` : s.id)),
  ).size;
  const uniqueNominees = new Set(categories.flatMap((c) => c.nominees.map((n) => n.id))).size;

  return {
    event: {
      id: full.id,
      name: full.name,
      status: full.status,
      startedAt: full.startedAt,
      endedAt: full.endedAt,
      version: full.version,
    },
    stats: {
      categories: categories.length,
      nominees: uniqueNominees,
      nominations: categories.reduce((s, c) => s + c.nominees.length, 0),
      clips: new Set(categories.flatMap((c) => (c.clips ?? []).map((x) => x.id))).size,
      openSubmissions,
      ballots,
      users,
    },
    categories,
    liveCounts,
    results: (full.results as unknown as EventResults | null) ?? null,
    reveal: full.reveal
      ? {
          categoryIndex: full.reveal.categoryIndex,
          revealedCount: full.reveal.revealedCount,
          finale: full.reveal.finale,
          paused: full.reveal.paused,
          playingClipId: full.reveal.playingClipId,
        }
      : null,
  };
}

export type AdminOverview = Awaited<ReturnType<typeof getAdminOverview>>;
