import { assertSameOrigin, handle, json } from "@/lib/http";
import { destroySession } from "@/lib/session";

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    await destroySession("user");
    return json({ ok: true });
  });
}
