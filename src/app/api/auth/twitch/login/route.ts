import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { authorizeUrl, mockProfile } from "@/lib/twitch";
import { prisma } from "@/lib/db";
import { createUserSession } from "@/lib/session";
import { clientIp, rateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  try {
    rateLimit(`login:${clientIp(req)}`, 30, 60_000);
  } catch {
    return NextResponse.redirect(`${env.appUrl}/?error=rate`);
  }

  // Rücksprungziel nach dem Login – feste Auswahl, niemals eine frei übergebene Adresse
  const jar = await cookies();
  if (url.searchParams.get("next") === "einreichen") {
    jar.set("oa_next", "einreichen", { httpOnly: true, secure: env.secureCookies, sameSite: "lax", path: "/api/auth/twitch", maxAge: 600 });
  } else if (!url.searchParams.has("mock")) {
    jar.delete({ name: "oa_next", path: "/api/auth/twitch" });
  }

  // Entwicklungsmodus ohne Twitch-App (in Produktion technisch ausgeschlossen)
  if (env.twitchMock) {
    const name = url.searchParams.get("mock");
    if (!name) return NextResponse.redirect(`${env.appUrl}/dev-login`);
    const p = mockProfile(name);
    const user = await prisma.user.upsert({
      where: { twitchId: p.twitchId },
      update: { login: p.login, displayName: p.displayName, avatarUrl: p.avatarUrl },
      create: p,
    });
    await createUserSession(user.id);
    const target = jar.get("oa_next")?.value === "einreichen" ? "/einreichen" : "/";
    jar.delete({ name: "oa_next", path: "/api/auth/twitch" });
    return NextResponse.redirect(`${env.appUrl}${target}`);
  }

  if (!env.twitchConfigured) return NextResponse.redirect(`${env.appUrl}/?error=config`);

  const state = randomToken(24);
  jar.set("oa_oauth_state", state, {
    httpOnly: true,
    secure: env.secureCookies,
    sameSite: "lax",
    path: "/api/auth/twitch",
    maxAge: 600,
  });
  return NextResponse.redirect(authorizeUrl(state));
}
