import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { getClip, getUserById } from "./twitch";
import { parseClipUrl } from "./clip-url";
import {
  getCurrentEvent,
  insertCategory,
  insertCategoryClip,
  insertNominee,
  lockEvent,
  requireCategory,
  toClipInfo,
  upsertClip,
  withSetupLock,
  type Tx,
} from "./event";
import type { CategoryType } from "./types";
import type { SubmissionDTO, SubmissionPageDTO } from "./submission-types";

/** Obergrenze je Twitch-Account und Event gegen Spam. */
const MAX_PER_USER = 60;

type Submitter = { id: string; twitchId: string };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// ------------------------------------------------------------------ Einreichen (Zuschauer)

/**
 * Legt eine Einsendung an. Der SHARE-Lock auf der Event-Zeile stellt sicher, dass
 * nach „Voting starten“ keine Einsendung mehr durchrutscht.
 */
async function insertSubmission(
  user: Submitter,
  duplicateMessage: string,
  build: (tx: Tx, eventId: string) => Promise<Omit<Prisma.SubmissionUncheckedCreateInput, "eventId" | "userId">>,
) {
  const event = await getCurrentEvent();
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockEvent(tx, event.id, "SHARE");
      if (locked.status !== "SETUP") {
        throw new HttpError(423, "Einsendungen sind nur möglich, solange das Voting noch nicht gestartet wurde.", "LOCKED");
      }
      const count = await tx.submission.count({ where: { eventId: event.id, userId: user.id } });
      if (count >= MAX_PER_USER) {
        throw new HttpError(429, `Du hast bereits ${MAX_PER_USER} Vorschläge eingereicht. Mehr sind pro Account nicht möglich.`, "LIMIT");
      }
      const data = await build(tx, event.id);
      return tx.submission.create({ data: { ...data, eventId: event.id, userId: user.id } });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new HttpError(409, duplicateMessage, "DUPLICATE");
    }
    throw e;
  }
}

export function submitCategory(
  user: Submitter,
  input: { name: string; abbreviation: string | null; description: string | null; reason: string | null },
) {
  return insertSubmission(user, "Du hast diese Kategorie bereits vorgeschlagen.", async (tx, eventId) => {
    const exists = await findCategoryByName(tx, eventId, input.name);
    if (exists) throw new HttpError(409, `Die Kategorie „${exists.name}“ gibt es bereits.`, "DUPLICATE");
    return {
      type: "CATEGORY",
      dedupeKey: `category:${norm(input.name)}:${user.twitchId}`,
      title: input.name,
      abbreviation: input.abbreviation,
      description: input.description,
      reason: input.reason,
    };
  });
}

export async function submitCandidate(user: Submitter, input: { categoryId: string; twitchId: string }) {
  // Profil verbindlich von Twitch laden: nur echte Accounts, keine Client-Daten
  const p = await getUserById(input.twitchId);
  if (!p) throw new HttpError(404, "Dieser Twitch-Nutzer existiert nicht (mehr).");
  return insertSubmission(user, `Du hast ${p.displayName} in dieser Kategorie bereits vorgeschlagen.`, async (tx, eventId) => {
    const cat = await requireCategory(tx, eventId, input.categoryId, "CANDIDATE");
    const already = await tx.categoryNominee.findFirst({
      where: { categoryId: cat.id, nominee: { twitchId: p.twitchId } },
    });
    if (already) throw new HttpError(409, `${p.displayName} ist in „${cat.name}“ bereits nominiert.`, "DUPLICATE");
    return {
      type: "CANDIDATE",
      dedupeKey: `candidate:${cat.id}:${p.twitchId}:${user.twitchId}`,
      title: p.displayName,
      categoryId: cat.id,
      categoryName: cat.name,
      candidateTwitchId: p.twitchId,
      candidateLogin: p.login,
      candidateDisplayName: p.displayName,
      candidateAvatarUrl: p.avatarUrl,
    };
  });
}

/** Prüft den Link und lädt die Clip-Daten von Twitch. */
export async function clipFromUrl(url: string) {
  const id = parseClipUrl(url);
  if (!id) {
    throw new HttpError(400, "Das ist kein gültiger Twitch-Clip-Link. Beispiel: https://clips.twitch.tv/…", "INVALID_CLIP");
  }
  const clip = await getClip(id);
  if (!clip) throw new HttpError(404, "Dieser Clip wurde bei Twitch nicht gefunden. Vielleicht wurde er gelöscht.", "CLIP_NOT_FOUND");
  return clip;
}

const CLIP_DUPLICATE = "Dieser Clip wurde bereits eingereicht.";

export async function previewClip(url: string) {
  const event = await getCurrentEvent();
  if (event.status !== "SETUP") throw new HttpError(423, "Einsendungen sind geschlossen.", "LOCKED");
  const clip = await clipFromUrl(url);
  const dup = await prisma.submission.findUnique({
    where: { eventId_dedupeKey: { eventId: event.id, dedupeKey: `clip:${clip.twitchClipId}` } },
    select: { id: true },
  });
  if (dup) throw new HttpError(409, CLIP_DUPLICATE, "DUPLICATE");
  return clip;
}

export async function submitClip(user: Submitter, url: string) {
  const clip = await clipFromUrl(url);
  return insertSubmission(user, CLIP_DUPLICATE, async (tx) => {
    const row = await upsertClip(tx, clip);
    return {
      type: "CLIP",
      dedupeKey: `clip:${clip.twitchClipId}`,
      title: clip.title,
      clipId: row.id,
      clipUrl: url.trim(),
    };
  });
}

/** Kategorien (ohne Kandidaten) und die eigenen Einsendungen für die Einreichungsseite. */
export async function getSubmissionPage(user: Submitter | null): Promise<SubmissionPageDTO> {
  const event = await getCurrentEvent();
  const open = event.status === "SETUP";
  const [categories, mine] = await Promise.all([
    open
      ? prisma.category.findMany({
          where: { eventId: event.id },
          orderBy: { priority: "asc" },
          select: { id: true, name: true, abbreviation: true, description: true, type: true },
        })
      : [],
    user
      ? prisma.submission.findMany({
          where: { eventId: event.id, userId: user.id },
          orderBy: { createdAt: "desc" },
          select: { id: true, type: true, title: true, categoryName: true, createdAt: true },
        })
      : [],
  ]);
  return {
    open,
    categories,
    // Der Bearbeitungsstand bleibt bewusst intern, damit Nominierungen nicht vorab bekannt werden
    mine: mine.map((m) => ({
      id: m.id,
      type: m.type,
      title: m.title,
      categoryName: m.type === "CANDIDATE" ? m.categoryName : null,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

// ------------------------------------------------------------------ Bearbeiten (Admin)

function findCategoryByName(tx: Tx, eventId: string, name: string) {
  return tx.category.findFirst({ where: { eventId, name: { equals: name.trim(), mode: "insensitive" } } });
}

/** Alle Einsendungen; gleiche Kandidaten-Vorschläge sind zu einem Eintrag zusammengefasst. */
export async function listSubmissions(): Promise<SubmissionDTO[]> {
  const event = await getCurrentEvent();
  const rows = await prisma.submission.findMany({
    where: { eventId: event.id },
    orderBy: { createdAt: "asc" },
    include: { user: true, clip: true, category: { select: { id: true, name: true } } },
  });
  const candidateKey = (s: (typeof rows)[number]) => `${s.categoryId ?? s.categoryName}:${s.candidateTwitchId}`;
  const proposals = new Map<string, number>();
  for (const s of rows) {
    if (s.type === "CANDIDATE") proposals.set(candidateKey(s), (proposals.get(candidateKey(s)) ?? 0) + 1);
  }
  const out = new Map<string, SubmissionDTO>();
  for (const s of rows) {
    const submitter = {
      displayName: s.user.displayName,
      login: s.user.login,
      avatarUrl: s.user.avatarUrl,
      createdAt: s.createdAt.toISOString(),
    };
    const key = s.type === "CANDIDATE" ? `${candidateKey(s)}:${s.status}` : s.id;
    const existing = out.get(key);
    if (existing) {
      existing.submitters.push(submitter);
      continue;
    }
    out.set(key, {
      id: s.id,
      type: s.type,
      status: s.status,
      createdAt: s.createdAt.toISOString(),
      processedAt: s.processedAt?.toISOString() ?? null,
      submitters: [submitter],
      title: s.title,
      abbreviation: s.abbreviation,
      description: s.description,
      reason: s.reason,
      categoryId: s.category?.id ?? null,
      categoryName: s.category?.name ?? s.categoryName,
      candidate:
        s.type === "CANDIDATE"
          ? { login: s.candidateLogin!, displayName: s.candidateDisplayName!, avatarUrl: s.candidateAvatarUrl! }
          : null,
      proposals: s.type === "CANDIDATE" ? proposals.get(candidateKey(s))! : 1,
      clip: s.clip ? toClipInfo(s.clip) : null,
      clipUrl: s.clipUrl,
    });
  }
  return [...out.values()].reverse(); // neueste zuerst
}

async function loadOpen(tx: Tx, eventId: string, id: string) {
  const s = await tx.submission.findFirst({ where: { id, eventId } });
  if (!s) throw new HttpError(404, "Einsendung nicht gefunden.");
  if (s.status !== "NEW") throw new HttpError(409, "Diese Einsendung wurde bereits bearbeitet.", "ALREADY_PROCESSED");
  return s;
}

/** Gleiche Kandidaten-Vorschläge werden gemeinsam erledigt. */
const sameOpen = (s: Awaited<ReturnType<typeof loadOpen>>): Prisma.SubmissionWhereInput =>
  s.type === "CANDIDATE"
    ? {
        eventId: s.eventId,
        type: "CANDIDATE",
        status: "NEW",
        categoryId: s.categoryId,
        // Der Name zählt nur, wenn die Kategorie gelöscht wurde (sonst kann er umbenannt worden sein)
        ...(s.categoryId ? {} : { categoryName: s.categoryName }),
        candidateTwitchId: s.candidateTwitchId,
      }
    : { id: s.id, status: "NEW" };

/**
 * „Ins Voting übernehmen“. Läuft komplett unter dem Event-Lock: parallele Klicks
 * werden serialisiert, der zweite findet den Status nicht mehr auf NEW vor.
 * already=true: Kandidat/Clip war schon in der Kategorie, es wurde nichts doppelt angelegt.
 */
export function acceptSubmission(id: string, opts: { categoryId?: string; categoryType?: CategoryType }) {
  return withSetupLock(async (tx, eventId) => {
    const s = await loadOpen(tx, eventId, id);
    let category: { id: string; name: string };
    let already = false;

    if (s.type === "CATEGORY") {
      const exists = await findCategoryByName(tx, eventId, s.title);
      if (exists) throw new HttpError(409, `Die Kategorie „${exists.name}“ gibt es bereits.`, "DUPLICATE");
      category = await insertCategory(tx, eventId, {
        type: opts.categoryType ?? "CANDIDATE",
        name: s.title,
        abbreviation: s.abbreviation,
        description: s.description,
      });
    } else if (s.type === "CANDIDATE") {
      if (!s.categoryId) throw new HttpError(409, "Die vorgeschlagene Kategorie existiert nicht mehr.", "CATEGORY_GONE");
      category = await requireCategory(tx, eventId, s.categoryId, "CANDIDATE");
      const r = await insertNominee(tx, eventId, s.categoryId, {
        twitchId: s.candidateTwitchId!,
        login: s.candidateLogin!,
        displayName: s.candidateDisplayName!,
        avatarUrl: s.candidateAvatarUrl!,
      });
      already = !r.created;
    } else {
      if (!opts.categoryId) throw new HttpError(400, "Bitte wähle eine Clip-Kategorie aus.", "CATEGORY_REQUIRED");
      if (!s.clipId) throw new HttpError(409, "Die Clip-Daten sind nicht mehr vorhanden.");
      category = await requireCategory(tx, eventId, opts.categoryId, "CLIP");
      already = !(await insertCategoryClip(tx, eventId, opts.categoryId, s.clipId));
    }

    await tx.submission.updateMany({
      where: sameOpen(s),
      data: { status: "ACCEPTED", processedAt: new Date(), categoryId: category.id, categoryName: category.name },
    });
    return { already, categoryName: category.name };
  });
}

export async function rejectSubmission(id: string) {
  const event = await getCurrentEvent();
  await prisma.$transaction(async (tx) => {
    await lockEvent(tx, event.id);
    const s = await loadOpen(tx, event.id, id);
    await tx.submission.updateMany({ where: sameOpen(s), data: { status: "REJECTED", processedAt: new Date() } });
  });
}
