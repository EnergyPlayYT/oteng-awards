import "server-only";
import { Prisma, type EventStatus } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { computeResults } from "./results";
import { applyRevealAction, publicReveal, RevealError, type RevealAction } from "./reveal";
import type { ConfigCategory, EventResults, FrozenConfig, PublicState, RevealPosition } from "./types";
import { notifyChange } from "./realtime";

type Tx = Prisma.TransactionClient;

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
async function lockEvent(tx: Tx, eventId: string, mode: "UPDATE" | "SHARE" = "UPDATE") {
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
async function withSetupLock<T>(fn: (tx: Tx, eventId: string) => Promise<T>): Promise<T> {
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

export function createCategory(input: CategoryInput) {
  return withSetupLock(async (tx, eventId) => {
    const max = await tx.category.aggregate({ where: { eventId }, _max: { priority: true } });
    return tx.category.create({
      data: {
        eventId,
        name: input.name,
        abbreviation: input.abbreviation || null,
        description: input.description || null,
        priority: (max._max.priority ?? 0) + 1,
      },
    });
  });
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

export function addNominee(
  categoryId: string,
  profile: { twitchId: string; login: string; displayName: string; avatarUrl: string },
) {
  return withSetupLock(async (tx, eventId) => {
    const cat = await tx.category.findFirst({ where: { id: categoryId, eventId } });
    if (!cat) throw new HttpError(404, "Kategorie nicht gefunden.");
    const nominee = await tx.nominee.upsert({
      where: { twitchId: profile.twitchId },
      update: { login: profile.login, displayName: profile.displayName, avatarUrl: profile.avatarUrl },
      create: profile,
    });
    const dup = await tx.categoryNominee.findUnique({
      where: { categoryId_nomineeId: { categoryId, nomineeId: nominee.id } },
    });
    if (dup) throw new HttpError(409, `${nominee.displayName} ist in dieser Kategorie bereits nominiert.`, "DUPLICATE");
    await tx.categoryNominee.create({ data: { categoryId, nomineeId: nominee.id } });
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

// ------------------------------------------------------------------ Lebenszyklus

async function loadConfig(tx: Tx, eventId: string): Promise<ConfigCategory[]> {
  const cats = await tx.category.findMany({
    where: { eventId },
    orderBy: { priority: "asc" },
    include: { nominees: { include: { nominee: true }, orderBy: { addedAt: "asc" } } },
  });
  return cats.map((c) => ({
    id: c.id,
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
  }));
}

export async function startVoting() {
  const event = await getCurrentEvent();
  await prisma.$transaction(async (tx) => {
    const locked = await lockEvent(tx, event.id);
    if (locked.status !== "SETUP") throw new HttpError(409, "Das Voting wurde bereits gestartet.");
    const categories = await loadConfig(tx, event.id);
    if (categories.length === 0) throw new HttpError(400, "Lege mindestens eine Kategorie an.");
    const empty = categories.filter((c) => c.nominees.length === 0);
    if (empty.length) {
      throw new HttpError(400, `Folgende Kategorien haben keine Kandidaten: ${empty.map((c) => c.name).join(", ")}`);
    }
    const config: FrozenConfig = { categories, frozenAt: new Date().toISOString() };
    await bump(tx, event.id, { status: "VOTING", startedAt: new Date(), config: config as unknown as Prisma.InputJsonValue });
  });
  notifyChange();
}

export async function endVoting() {
  const event = await getCurrentEvent();
  await prisma.$transaction(
    async (tx) => {
      const locked = await lockEvent(tx, event.id);
      if (locked.status !== "VOTING") throw new HttpError(409, "Das Voting läuft nicht.");
      const fresh = await tx.votingEvent.findUniqueOrThrow({ where: { id: event.id } });
      const config = fresh.config as unknown as FrozenConfig;
      const grouped = await tx.vote.groupBy({
        by: ["categoryId", "nomineeId"],
        where: { eventId: event.id },
        _count: { _all: true },
      });
      const counts = new Map(grouped.map((g) => [`${g.categoryId}:${g.nomineeId}`, g._count._all]));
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
    await tx.revealState.update({ where: { eventId: event.id }, data: next });
    await bump(tx, event.id);
    return next;
  });
  notifyChange();
  return pos;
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
          name: c.name,
          abbreviation: c.abbreviation,
          description: c.description,
          priority: c.priority,
          nominees: { create: c.nominees.map((n) => ({ nomineeId: n.id })) },
        },
      });
    }
    return next;
  });
  notifyChange();
  return created;
}

// ------------------------------------------------------------------ Abstimmen

export async function submitBallot(user: { id: string; twitchId: string }, selections: Record<string, string>) {
  const event = await getCurrentEvent();
  try {
    await prisma.$transaction(
      async (tx) => {
        const locked = await lockEvent(tx, event.id, "SHARE");
        if (locked.status !== "VOTING") throw new HttpError(409, "Das Voting ist nicht (mehr) geöffnet.", "CLOSED");
        const fresh = await tx.votingEvent.findUniqueOrThrow({ where: { id: event.id }, select: { config: true } });
        const config = fresh.config as unknown as FrozenConfig;

        // Vollständigkeit + Gültigkeit serverseitig prüfen
        const keys = Object.keys(selections);
        if (keys.length !== config.categories.length) {
          throw new HttpError(400, "Bitte stimme in jeder Kategorie genau einmal ab.");
        }
        for (const c of config.categories) {
          const pick = selections[c.id];
          if (!pick || !c.nominees.some((n) => n.id === pick)) {
            throw new HttpError(400, `Ungültige Auswahl in der Kategorie „${c.name}“.`);
          }
        }

        const ballot = await tx.ballot.create({
          data: { eventId: event.id, userId: user.id, voterTwitchId: user.twitchId },
        });
        await tx.vote.createMany({
          data: config.categories.map((c) => ({
            ballotId: ballot.id,
            eventId: event.id,
            voterTwitchId: user.twitchId,
            categoryId: c.id,
            nomineeId: selections[c.id],
          })),
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new HttpError(409, "Du hast bereits abgestimmt.", "ALREADY_VOTED");
    }
    throw e;
  }
}

export async function hasVoted(twitchId: string) {
  const event = await getCurrentEvent();
  const b = await prisma.ballot.findUnique({
    where: { eventId_voterTwitchId: { eventId: event.id, voterTwitchId: twitchId } },
    select: { id: true },
  });
  return Boolean(b);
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
    const grouped = await prisma.vote.groupBy({
      by: ["categoryId", "nomineeId"],
      where: { eventId: event.id },
      _count: { _all: true },
    });
    liveCounts = Object.fromEntries(grouped.map((g) => [`${g.categoryId}:${g.nomineeId}`, g._count._all]));
  }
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
        }
      : null,
  };
}

export type AdminOverview = Awaited<ReturnType<typeof getAdminOverview>>;
