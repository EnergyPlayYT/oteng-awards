import "server-only";
import { env } from "./env";
import { HttpError } from "./http";
import type { ClipInfo } from "./types";

export type TwitchProfile = {
  twitchId: string;
  login: string;
  displayName: string;
  avatarUrl: string;
};

const AUTH_BASE = "https://id.twitch.tv/oauth2";
const HELIX = "https://api.twitch.tv/helix";
const TIMEOUT_MS = 8000;

export const callbackUrl = () => `${env.appUrl}/api/auth/twitch/callback`;

async function twitchFetch(url: string, init?: RequestInit) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    throw new HttpError(502, "Twitch ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.", "TWITCH_DOWN");
  }
}

// ------------------------------------------------------------------ OAuth (User-Login)

export function authorizeUrl(state: string) {
  const p = new URLSearchParams({
    client_id: env.twitchClientId,
    redirect_uri: callbackUrl(),
    response_type: "code",
    scope: "", // Für Name, ID und Profilbild sind keine Scopes nötig
    state,
    force_verify: "false",
  });
  return `${AUTH_BASE}/authorize?${p}`;
}

/**
 * Tauscht den Authorization-Code serverseitig gegen ein Token, validiert es bei
 * Twitch, liest das Profil und widerruft das Token direkt wieder.
 * Es wird kein Twitch-Token gespeichert.
 */
export async function profileFromCode(code: string): Promise<TwitchProfile> {
  const tokenRes = await twitchFetch(`${AUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.twitchClientId,
      client_secret: env.twitchClientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: callbackUrl(),
    }),
  });
  if (!tokenRes.ok) throw new HttpError(401, "Twitch-Anmeldung fehlgeschlagen (Code ungültig).");
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) throw new HttpError(401, "Twitch hat kein Token geliefert.");

  try {
    // Token bei Twitch validieren: gehört es wirklich zu unserer App?
    const v = await twitchFetch(`${AUTH_BASE}/validate`, {
      headers: { Authorization: `OAuth ${access_token}` },
    });
    if (!v.ok) throw new HttpError(401, "Twitch-Token ungültig.");
    const info = (await v.json()) as { client_id?: string; user_id?: string };
    if (info.client_id !== env.twitchClientId || !info.user_id) {
      throw new HttpError(401, "Twitch-Token gehört nicht zu dieser Anwendung.");
    }

    const u = await twitchFetch(`${HELIX}/users`, {
      headers: { Authorization: `Bearer ${access_token}`, "Client-Id": env.twitchClientId },
    });
    if (!u.ok) throw new HttpError(502, "Twitch-Profil konnte nicht geladen werden.");
    const data = (await u.json()) as { data?: HelixUser[] };
    const user = data.data?.[0];
    if (!user || user.id !== info.user_id) throw new HttpError(401, "Twitch-Profil stimmt nicht überein.");
    return mapHelixUser(user);
  } finally {
    // Token sofort widerrufen – wir brauchen es nicht weiter.
    void twitchFetch(`${AUTH_BASE}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.twitchClientId, token: access_token }),
    }).catch(() => {});
  }
}

// ------------------------------------------------------------------ App-Token (Suche)

type HelixUser = { id: string; login: string; display_name: string; profile_image_url: string };

function mapHelixUser(u: HelixUser): TwitchProfile {
  return { twitchId: u.id, login: u.login, displayName: u.display_name || u.login, avatarUrl: u.profile_image_url };
}

const g = globalThis as unknown as { __twitchAppToken?: { token: string; expires: number } };

async function appToken(force = false): Promise<string> {
  const cached = g.__twitchAppToken;
  if (!force && cached && cached.expires > Date.now() + 60_000) return cached.token;
  const res = await twitchFetch(`${AUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.twitchClientId,
      client_secret: env.twitchClientSecret,
      grant_type: "client_credentials",
    }),
  });
  if (!res.ok) throw new HttpError(502, "Twitch-App-Token konnte nicht erstellt werden. Client-ID/Secret prüfen.");
  const body = (await res.json()) as { access_token: string; expires_in: number };
  g.__twitchAppToken = { token: body.access_token, expires: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

async function helix<T>(path: string): Promise<T> {
  let token = await appToken();
  let res = await twitchFetch(`${HELIX}${path}`, {
    headers: { Authorization: `Bearer ${token}`, "Client-Id": env.twitchClientId },
  });
  if (res.status === 401) {
    token = await appToken(true);
    res = await twitchFetch(`${HELIX}${path}`, {
      headers: { Authorization: `Bearer ${token}`, "Client-Id": env.twitchClientId },
    });
  }
  if (res.status === 429) throw new HttpError(429, "Twitch-Ratelimit erreicht. Bitte kurz warten.");
  if (!res.ok) throw new HttpError(502, `Twitch-API-Fehler (${res.status}).`);
  return (await res.json()) as T;
}

const LOGIN_RE = /^[a-zA-Z0-9_]{1,25}$/;

/** Sucht Twitch-Nutzer: exakter Login-Treffer zuerst, dann ähnliche Kanäle. */
export async function searchUsers(query: string): Promise<TwitchProfile[]> {
  const q = query.trim().replace(/^@/, "");
  if (!q) return [];
  if (env.twitchMock) return mockSearch(q);

  const results: TwitchProfile[] = [];
  const seen = new Set<string>();
  if (LOGIN_RE.test(q)) {
    const exact = await helix<{ data: HelixUser[] }>(`/users?login=${encodeURIComponent(q.toLowerCase())}`);
    for (const u of exact.data) {
      results.push(mapHelixUser(u));
      seen.add(u.id);
    }
  }
  const channels = await helix<{
    data: { id: string; broadcaster_login: string; display_name: string; thumbnail_url: string }[];
  }>(`/search/channels?first=12&query=${encodeURIComponent(q)}`);
  for (const c of channels.data) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    results.push({ twitchId: c.id, login: c.broadcaster_login, displayName: c.display_name, avatarUrl: c.thumbnail_url });
  }
  return results.slice(0, 12);
}

/** Lädt die verbindlichen Profildaten direkt von Twitch (nie dem Client vertrauen). */
export async function getUserById(twitchId: string): Promise<TwitchProfile | null> {
  if (env.twitchMock) return mockProfile(twitchId.replace(/^mock_/, ""));
  if (!/^\d{1,20}$/.test(twitchId)) return null;
  const res = await helix<{ data: HelixUser[] }>(`/users?id=${twitchId}`);
  return res.data[0] ? mapHelixUser(res.data[0]) : null;
}

type HelixClip = {
  id: string;
  url: string;
  title: string;
  creator_name: string;
  broadcaster_name: string;
  thumbnail_url: string;
  duration?: number;
};

/** Lädt einen Clip verbindlich über die Twitch-API. null = existiert nicht (mehr). */
export async function getClip(clipId: string): Promise<Omit<ClipInfo, "id"> | null> {
  if (env.twitchMock) return mockClip(clipId);
  if (!env.twitchConfigured) throw new HttpError(503, "Twitch ist nicht konfiguriert.");
  const res = await helix<{ data: HelixClip[] }>(`/clips?id=${encodeURIComponent(clipId)}`);
  const c = res.data[0];
  if (!c) return null;
  return {
    twitchClipId: c.id,
    url: c.url,
    title: c.title.trim() || "Ohne Titel",
    creatorName: c.creator_name,
    broadcasterName: c.broadcaster_name,
    thumbnailUrl: c.thumbnail_url,
    duration: typeof c.duration === "number" ? c.duration : null,
  };
}

// ------------------------------------------------------------------ Entwicklungs-Mock
// Nur aktiv mit TWITCH_MOCK=true UND NODE_ENV !== "production".

export function mockAvatar(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const initials = name.slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},45%,32%)"/><stop offset="1" stop-color="hsl(${(h + 40) % 360},55%,12%)"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><text x="150" y="185" font-family="Georgia,serif" font-size="120" fill="#F5D76E" text-anchor="middle">${initials.replace(/[<&>"]/g, "")}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export function mockProfile(name: string): TwitchProfile {
  const login = name.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 25) || "viewer";
  return { twitchId: `mock_${login}`, login, displayName: name.slice(0, 25), avatarUrl: mockAvatar(login) };
}

/** Slugs mit „missing“ simulieren einen nicht (mehr) existierenden Clip. */
function mockClip(slug: string): Omit<ClipInfo, "id"> | null {
  if (/missing/i.test(slug)) return null;
  const title = slug.replace(/([a-z])([A-Z])/g, "$1 $2").slice(0, 60);
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="272"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},50%,34%)"/><stop offset="1" stop-color="hsl(${(h + 60) % 360},60%,10%)"/></linearGradient></defs><rect width="480" height="272" fill="url(#g)"/><circle cx="360" cy="70" r="120" fill="hsl(${(h + 30) % 360},60%,45%)" opacity="0.25"/></svg>`;
  return {
    twitchClipId: slug,
    url: `https://clips.twitch.tv/${slug}`,
    title,
    creatorName: `Clipper${h}`,
    broadcasterName: "Oteng77",
    thumbnailUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    duration: 12 + (h % 45),
  };
}

function mockSearch(q: string): TwitchProfile[] {
  const base = q.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) || "user";
  return [base, `${base}_tv`, `${base}Live`, `the${base}`].map(mockProfile);
}
