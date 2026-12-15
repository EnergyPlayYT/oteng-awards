import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/http";
import { createUserSession, pruneSessions } from "@/lib/session";
import { profileFromCode } from "@/lib/twitch";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const target = jar.get("oa_next")?.value === "einreichen" ? "/einreichen" : "/";
  jar.delete({ name: "oa_next", path: "/api/auth/twitch" });
  const fail = (code: string) => NextResponse.redirect(`${env.appUrl}/?error=${code}`);

  const expected = jar.get("oa_oauth_state")?.value;
  jar.delete({ name: "oa_oauth_state", path: "/api/auth/twitch" });

  if (url.searchParams.get("error")) return fail("denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !expected || !safeEqual(state, expected)) return fail("state");

  try {
    const p = await profileFromCode(code);
    const user = await prisma.user.upsert({
      where: { twitchId: p.twitchId },
      update: { login: p.login, displayName: p.displayName, avatarUrl: p.avatarUrl },
      create: p,
    });
    await createUserSession(user.id);
    void pruneSessions().catch(() => {});
    return NextResponse.redirect(`${env.appUrl}${target}`);
  } catch (e) {
    console.error("[twitch-callback]", e);
    return fail(e instanceof HttpError && e.code === "TWITCH_DOWN" ? "twitch" : "auth");
  }
}
