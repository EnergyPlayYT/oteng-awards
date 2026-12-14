import { z } from "zod";
import { assertSameOrigin, handle, HttpError, json, requireAdmin } from "@/lib/http";
import { addNominee } from "@/lib/event";
import { getUserById } from "@/lib/twitch";

type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ twitchId: z.string().min(1).max(40) });

export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id } = await ctx.params;
    const { twitchId } = Body.parse(await req.json());
    // Profildaten verbindlich von Twitch laden – keine Client-Daten übernehmen
    const profile = await getUserById(twitchId);
    if (!profile) throw new HttpError(404, "Dieser Twitch-Nutzer existiert nicht (mehr).");
    return json(await addNominee(id, profile), 201);
  });
}
