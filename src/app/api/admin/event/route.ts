import { z } from "zod";
import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { createNextEvent, endVoting, enterRevealMode, startVoting } from "@/lib/event";

const Body = z.object({ action: z.enum(["start", "end", "reveal", "newEvent"]) });

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { action } = Body.parse(await req.json());
    if (action === "start") await startVoting();
    else if (action === "end") await endVoting();
    else if (action === "reveal") await enterRevealMode();
    else await createNextEvent();
    return json({ ok: true });
  });
}
