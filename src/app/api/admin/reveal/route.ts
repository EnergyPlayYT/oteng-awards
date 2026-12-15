import { z } from "zod";
import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { revealAction, setStageClip } from "@/lib/event";

const ClipBody = z.union([
  z.object({ action: z.literal("playClip"), clipId: z.string().min(1).max(64) }),
  z.object({ action: z.literal("stopClip") }),
]);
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
    const raw = await req.json();
    const clip = ClipBody.safeParse(raw);
    if (clip.success) {
      await setStageClip(clip.data.action === "playClip" ? clip.data.clipId : null);
      return json({ ok: true });
    }
    const { action, expected } = Body.parse(raw);
    return json({ ok: true, position: await revealAction(action, expected) });
  });
}
