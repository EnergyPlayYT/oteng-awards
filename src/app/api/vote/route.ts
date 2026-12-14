import { z } from "zod";
import { assertSameOrigin, clientIp, handle, json, rateLimit, requireUser } from "@/lib/http";
import { submitBallot } from "@/lib/event";

const Body = z.object({
  selections: z.record(z.string().min(1).max(64), z.string().min(1).max(64)),
});

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimit(`vote:${user.twitchId}`, 10, 60_000);
    rateLimit(`vote-ip:${clientIp(req)}`, 60, 60_000);
    const { selections } = Body.parse(await req.json());
    await submitBallot(user, selections);
    return json({ ok: true });
  });
}
