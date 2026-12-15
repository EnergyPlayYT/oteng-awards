import { z } from "zod";
import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { acceptSubmission, rejectSubmission } from "@/lib/submissions";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("accept"),
    categoryId: z.string().min(1).max(64).optional(),
    categoryType: z.enum(["CANDIDATE", "CLIP"]).optional(),
  }),
  z.object({ action: z.literal("reject") }),
]);

export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { id } = await ctx.params;
    const body = Body.parse(await req.json());
    if (body.action === "accept") return json({ ok: true, ...(await acceptSubmission(id, body)) });
    await rejectSubmission(id);
    return json({ ok: true });
  });
}
