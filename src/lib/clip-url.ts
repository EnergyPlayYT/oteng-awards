// Erkennt Twitch-Clip-Links. Rein und ohne Server-Abhängigkeiten, damit testbar.

const SLUG = /^[A-Za-z0-9_-]{1,100}$/;

/**
 * Liefert die Clip-ID eines offiziellen Twitch-Clip-Links, sonst null.
 * Erlaubt: clips.twitch.tv/<id>, clips.twitch.tv/embed?clip=<id>,
 * twitch.tv/<kanal>/clip/<id> (auch www. und m.). Alles andere wird abgelehnt.
 */
export function parseClipUrl(input: string): string | null {
  let raw = input.trim();
  if (!raw || raw.length > 500) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined = null;
  if (host === "clips.twitch.tv") {
    if (parts.length === 1) id = parts[0] === "embed" ? url.searchParams.get("clip") : parts[0];
  } else if (host === "twitch.tv" || host === "www.twitch.tv" || host === "m.twitch.tv") {
    if (parts.length === 3 && parts[1] === "clip" && /^\w{1,25}$/.test(parts[0])) id = parts[2];
    else if (parts.length === 2 && parts[0] === "clip") id = parts[1];
  }
  return id && SLUG.test(id) ? id : null;
}

/** 73.4 → "1:13" */
export function formatDuration(seconds: number | null | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
