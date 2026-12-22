import { handle, json } from "@/lib/http";
import { getUser } from "@/lib/session";
import { getVoteCooldown } from "@/lib/event";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await getUser();
    const cooldown = user ? await getVoteCooldown(user.twitchId) : null;
    return json({
      user: user
        ? { twitchId: user.twitchId, login: user.login, displayName: user.displayName, avatarUrl: user.avatarUrl }
        : null,
      // true, solange der 24-Stunden-Cooldown läuft
      hasVoted: Boolean(cooldown),
      cooldown,
      mockLogin: env.twitchMock,
    });
  });
}
