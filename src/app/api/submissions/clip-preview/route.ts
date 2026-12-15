import { z } from "zod";
import { assertSameOrigin, handle, json, rateLimit, requireUser } from "@/lib/http";
import { previewClip } from "@/lib/submissions";

const Body = z.object({ url: z.string().min(1).max(500) });

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimit(`clip-preview:${user.twitchId}`, 20, 60_000);
    const { url } = Body.parse(await req.json());
    return json({ clip: await previewClip(url) });
  });
}
