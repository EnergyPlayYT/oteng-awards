import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { createCategory } from "@/lib/event";
import { CategoryBody } from "./schema";

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const body = CategoryBody.parse(await req.json());
    return json(await createCategory(body), 201);
  });
}
