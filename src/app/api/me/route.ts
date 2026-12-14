import { handle, json } from "@/lib/http";
import { getUser } from "@/lib/session";
import { hasVoted } from "@/lib/event";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await getUser();
    return json({
      user: user
        ? { twitchId: user.twitchId, login: user.login, displayName: user.displayName, avatarUrl: user.avatarUrl }
        : null,
      hasVoted: user ? await hasVoted(user.twitchId) : false,
      mockLogin: env.twitchMock,
    });
  });
}
