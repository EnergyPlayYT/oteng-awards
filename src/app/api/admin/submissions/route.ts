import { handle, json, requireAdmin } from "@/lib/http";
import { listSubmissions } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json({ submissions: await listSubmissions() });
  });
}
