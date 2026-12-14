import { handle, HttpError, json, rateLimit, requireAdmin } from "@/lib/http";
import { searchUsers } from "@/lib/twitch";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    rateLimit(`search:${admin.id}`, 60, 60_000);
    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    if (q.length < 2) throw new HttpError(400, "Bitte mindestens 2 Zeichen eingeben.");
    if (q.length > 50) throw new HttpError(400, "Suchbegriff ist zu lang.");
    if (!env.twitchMock && !env.twitchConfigured) {
      throw new HttpError(503, "Twitch ist nicht konfiguriert (TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET).");
    }
    return json({ results: await searchUsers(q) });
  });
}
