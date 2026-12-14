import { z } from "zod";
import { verifyAdmin } from "@/lib/admin-auth";
import { assertSameOrigin, clientIp, handle, HttpError, json, rateLimit } from "@/lib/http";
import { createAdminSession } from "@/lib/session";

const Body = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(200) });

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    rateLimit(`admin-login:${clientIp(req)}`, 8, 5 * 60_000);
    const { username, password } = Body.parse(await req.json());
    const admin = await verifyAdmin(username.trim(), password);
    if (!admin) throw new HttpError(401, "Benutzername oder Passwort ist falsch.");
    await createAdminSession(admin.id);
    return json({ ok: true });
  });
}
