import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/session";
import { GUIDE_HTML } from "./content";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
// Name und E-Mail kommen aus der Umgebung: Der Code ist öffentlich.
const legal = (key: string) => () => esc(process.env[key]?.trim() || "siehe Impressum");

/** Leitfaden für die Leitung – nur mit gültiger Admin-Sitzung sichtbar. */
export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.redirect(new URL("/admin/login", req.url), 303);
  const html = GUIDE_HTML.replace("{{LEGAL_NAME}}", legal("LEGAL_NAME")).replace("{{LEGAL_EMAIL}}", legal("LEGAL_EMAIL"));
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
