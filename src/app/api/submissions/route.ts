import { z } from "zod";
import { assertSameOrigin, clientIp, handle, json, rateLimit, requireUser } from "@/lib/http";
import { getUser } from "@/lib/session";
import { getSubmissionPage, submitCandidate, submitCategory, submitClip } from "@/lib/submissions";
import { CategoryBody } from "../admin/categories/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => json(await getSubmissionPage(await getUser())));
}

const Body = z.discriminatedUnion("type", [
  CategoryBody.extend({
    type: z.literal("CATEGORY"),
    reason: z.string().trim().max(500, "Die Begründung ist zu lang.").nullish().transform((v) => v || null),
  }),
  z.object({ type: z.literal("CANDIDATE"), categoryId: z.string().min(1).max(64), twitchId: z.string().min(1).max(40) }),
  z.object({ type: z.literal("CLIP"), url: z.string().min(1).max(500) }),
]);

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimit(`submit:${user.twitchId}`, 15, 60_000);
    rateLimit(`submit-ip:${clientIp(req)}`, 60, 60_000);
    const body = Body.parse(await req.json());
    if (body.type === "CATEGORY") await submitCategory(user, body);
    else if (body.type === "CANDIDATE") await submitCandidate(user, body);
    else await submitClip(user, body.url);
    return json({ ok: true }, 201);
  });
}
