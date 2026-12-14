import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { deleteCategory, updateCategory } from "@/lib/event";
import { CategoryBody } from "../schema";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id } = await ctx.params;
    const body = CategoryBody.parse(await req.json());
    return json(await updateCategory(id, body));
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id } = await ctx.params;
    await deleteCategory(id);
    return json({ ok: true });
  });
}
