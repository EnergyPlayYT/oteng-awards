import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt. Siehe .env.example`);
  return v;
}

export const env = {
  get appUrl() {
    return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  },
  get twitchClientId() {
    return required("TWITCH_CLIENT_ID");
  },
  get twitchClientSecret() {
    return required("TWITCH_CLIENT_SECRET");
  },
  get twitchConfigured() {
    return Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);
  },
  /** Entwicklungs-Modus ohne echte Twitch-App. In Produktion IMMER deaktiviert. */
  get twitchMock() {
    return process.env.NODE_ENV !== "production" && process.env.TWITCH_MOCK === "true";
  },
  get secureCookies() {
    return this.appUrl.startsWith("https://");
  },
  get channelUrl() {
    return process.env.NEXT_PUBLIC_TWITCH_CHANNEL_URL || "https://www.twitch.tv/oteng77";
  },
};
