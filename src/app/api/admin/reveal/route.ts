import { z } from "zod";
import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { revealAction } from "@/lib/event";

const Body = z.object({
  action: z.enum(["start", "next", "nextCategory", "back", "pause", "resume"]),
  expected: z
    .object({ categoryIndex: z.number().int(), revealedCount: z.number().int(), finale: z.boolean() })
    .optional(),
});

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const { action, expected } = Body.parse(await req.json());
    return json({ ok: true, position: await revealAction(action, expected) });
  });
}
