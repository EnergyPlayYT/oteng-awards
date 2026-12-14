import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/session";
import { GUIDE_HTML } from "./content";

export const dynamic = "force-dynamic";

/** Leitfaden für die Leitung – nur mit gültiger Admin-Sitzung sichtbar. */
export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.redirect(new URL("/admin/login", req.url), 303);
  return new NextResponse(GUIDE_HTML, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
