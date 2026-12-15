import { handle, HttpError, json, rateLimit, requireUser } from "@/lib/http";
import { getCurrentEvent } from "@/lib/event";
import { searchUsers } from "@/lib/twitch";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Twitch-Suche für Kandidaten-Vorschläge (nur angemeldet und vor dem Votingstart). */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    rateLimit(`user-search:${user.twitchId}`, 25, 60_000);
    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    if (q.length < 2) throw new HttpError(400, "Bitte mindestens 2 Zeichen eingeben.");
    if (q.length > 50) throw new HttpError(400, "Suchbegriff ist zu lang.");
    if ((await getCurrentEvent()).status !== "SETUP") throw new HttpError(423, "Einsendungen sind geschlossen.", "LOCKED");
    if (!env.twitchMock && !env.twitchConfigured) throw new HttpError(503, "Die Twitch-Suche ist gerade nicht verfügbar.");
    return json({ results: await searchUsers(q) });
  });
}
