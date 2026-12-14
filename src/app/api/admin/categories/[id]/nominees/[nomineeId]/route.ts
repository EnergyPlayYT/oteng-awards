import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { removeNominee } from "@/lib/event";

type Ctx = { params: Promise<{ id: string; nomineeId: string }> };

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id, nomineeId } = await ctx.params;
    await removeNominee(id, nomineeId);
    return json({ ok: true });
  });
}
