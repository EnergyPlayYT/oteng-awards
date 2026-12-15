import { assertSameOrigin, handle, json, requireAdmin } from "@/lib/http";
import { createCategory } from "@/lib/event";
import { NewCategoryBody } from "./schema";

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    await requireAdmin();
    const body = NewCategoryBody.parse(await req.json());
    return json(await createCategory(body), 201);
  });
}
