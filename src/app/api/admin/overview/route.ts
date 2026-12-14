import { handle, json, requireAdmin } from "@/lib/http";
import { getAdminOverview } from "@/lib/event";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await getAdminOverview());
  });
}
