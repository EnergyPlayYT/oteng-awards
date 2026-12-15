import { z } from "zod";
import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { moveClip, removeClip } from "@/lib/event";

type Ctx = { params: Promise<{ id: string; clipId: string }> };
const Move = z.object({ targetCategoryId: z.string().min(1).max(64) });

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id, clipId } = await ctx.params;
    const { targetCategoryId } = Move.parse(await req.json());
    await moveClip(id, clipId, targetCategoryId);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id, clipId } = await ctx.params;
    await removeClip(id, clipId);
    return json({ ok: true });
  });
}
