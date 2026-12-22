/** Zeit zwischen zwei Abstimmungen desselben Twitch-Accounts. */
export const VOTE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Verbleibende Zeit als HH:MM:SS. Rundet auf volle Sekunden auf, damit 00:00:00 erst am Ende erscheint. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Status für die Anzeige. Entscheiden darf allein der Server. */
export type VoteCooldown = { remainingMs: number; nextVoteAt: string };
