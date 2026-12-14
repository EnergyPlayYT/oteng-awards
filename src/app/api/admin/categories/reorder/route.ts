import { z } from "zod";
import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { reorderCategories } from "@/lib/event";

const Body = z.object({ order: z.array(z.string().min(1).max(64)).min(1).max(100) });

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { order } = Body.parse(await req.json());
    await reorderCategories(order);
    return json({ ok: true });
  });
}
