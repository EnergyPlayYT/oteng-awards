import { z } from "zod";
import { assertSameOrigin, handle, json, rateLimit, requireAdmin } from "@/lib/http";
import { addClip } from "@/lib/event";
import { clipFromUrl } from "@/lib/submissions";

type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ url: z.string().min(1).max(500) });

export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    const admin = await requireAdmin();
    rateLimit(`admin-clip:${admin.id}`, 60, 60_000);
    const { id } = await ctx.params;
    const { url } = Body.parse(await req.json());
    return json(await addClip(id, await clipFromUrl(url)), 201);
  });
}
