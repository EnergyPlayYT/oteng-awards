import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { env } from "./env";
import { getAdmin, getUser } from "./session";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    /** Zusätzliche Angaben für den Client, z. B. die verbleibende Cooldown-Zeit */
    public data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Einheitliche Fehlerbehandlung für alle API-Routen. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) {
      return json({ ...err.data, error: err.message, code: err.code }, err.status);
    }
    if (err instanceof ZodError) {
      return json({ error: "Ungültige Eingabe.", details: err.issues.map((i) => i.message) }, 400);
    }
    console.error("[api]", err);
    return json({ error: "Interner Serverfehler. Bitte versuche es erneut." }, 500);
  }
}

/**
 * CSRF-Schutz: Zustandsändernde Requests müssen von der eigenen Origin kommen.
 * Ergänzt SameSite-Cookies.
 */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) throw new HttpError(403, "Fehlender Origin-Header.");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "Ungültige Herkunft.");
  }
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(env.appUrl).host);
  } catch {}
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) allowed.add(host);
  if (!allowed.has(originHost)) throw new HttpError(403, "Anfrage von fremder Herkunft blockiert.");
}

export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) throw new HttpError(401, "Admin-Anmeldung erforderlich.");
  return admin;
}

export async function requireUser() {
  const user = await getUser();
  if (!user) throw new HttpError(401, "Bitte melde dich mit Twitch an.");
  return user;
}

export function clientIp(req: Request) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

// ---- einfacher In-Memory-Rate-Limiter (pro Serverprozess) ----
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    }
    return;
  }
  b.count++;
  if (b.count > limit) {
    throw new HttpError(429, "Zu viele Anfragen. Bitte warte einen Moment.");
  }
}
