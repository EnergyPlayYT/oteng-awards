import { handle } from "@/lib/http";
import { getPublicState } from "@/lib/event";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () =>
    NextResponse.json(await getPublicState(), {
      headers: {
        // Browser: nie cachen. CDN (Vercel/Netlify): 1 Sekunde teilen – egal wie viele Zuschauer
        // pollen, die Funktion läuft höchstens ~1x pro Sekunde. Enthält keine privaten Daten.
        "Cache-Control": "no-store",
        "Netlify-CDN-Cache-Control": "public, s-maxage=1, stale-while-revalidate=1",
        "CDN-Cache-Control": "public, s-maxage=1, stale-while-revalidate=1",
        "Vercel-CDN-Cache-Control": "public, s-maxage=1, stale-while-revalidate=1",
      },
    }),
  );
}
