import { z } from "zod";
import { assertSameOrigin, handle, json, rateLimit, requireAdmin } from "@/lib/http";
import { clipFromUrl } from "@/lib/submissions";
import { SAMPLE_CLIP_IDS } from "@/lib/testrun";
import { getClip } from "@/lib/twitch";
import type { ClipInfo } from "@/lib/types";

export const dynamic = "force-dynamic";

// Testbereich: fragt nur Twitch ab und schreibt nie in die Datenbank.

/** Beispiel-Clips mit echten Angaben von Twitch. Gelöschte Clips fallen heraus. */
export async function GET() {
  return handle(async () => {
    const admin = await requireAdmin();
    rateLimit(`test-clips:${admin.id}`, 20, 60_000);
    const found = await Promise.allSettled(SAMPLE_CLIP_IDS.map((id) => getClip(id)));
    const clips: ClipInfo[] = found.flatMap((r) =>
      r.status === "fulfilled" && r.value ? [{ ...r.value, id: r.value.twitchClipId }] : [],
    );
    return json({ clips });
  });
}

const Body = z.object({ url: z.string().min(1).max(500) });

/** Prüft einen Clip-Link genau wie eine echte Einsendung, speichert ihn aber nicht. */
export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const admin = await requireAdmin();
    rateLimit(`test-clip:${admin.id}`, 30, 60_000);
    const { url } = Body.parse(await req.json());
    return json({ clip: await clipFromUrl(url) });
  });
}
