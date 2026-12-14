import "server-only";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { env } from "./env";
import { randomToken, sha256 } from "./crypto";

export const USER_COOKIE = "oa_session";
export const ADMIN_COOKIE = "oa_admin";

const USER_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 Tage
const ADMIN_TTL_MS = 1000 * 60 * 60 * 12; // 12 Stunden

type Kind = "user" | "admin";

async function create(kind: Kind, ownerId: string) {
  const token = randomToken();
  const ttl = kind === "user" ? USER_TTL_MS : ADMIN_TTL_MS;
  const expiresAt = new Date(Date.now() + ttl);
  await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      expiresAt,
      userId: kind === "user" ? ownerId : null,
      adminId: kind === "admin" ? ownerId : null,
    },
  });
  const jar = await cookies();
  jar.set(kind === "user" ? USER_COOKIE : ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: env.secureCookies,
    // Lax für User (OAuth-Redirect von Twitch), Strict für Admin
    sameSite: kind === "user" ? "lax" : "strict",
    path: "/",
    expires: expiresAt,
  });
}

export const createUserSession = (userId: string) => create("user", userId);
export const createAdminSession = (adminId: string) => create("admin", adminId);

async function lookup(kind: Kind) {
  const jar = await cookies();
  const token = jar.get(kind === "user" ? USER_COOKIE : ADMIN_COOKIE)?.value;
  if (!token || token.length > 200) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true, admin: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session;
}

export async function getUser() {
  const s = await lookup("user");
  return s?.user ?? null;
}

export async function getAdmin() {
  const s = await lookup("admin");
  return s?.admin ? { id: s.admin.id, username: s.admin.username } : null;
}

export async function destroySession(kind: Kind) {
  const jar = await cookies();
  const name = kind === "user" ? USER_COOKIE : ADMIN_COOKIE;
  const token = jar.get(name)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(name);
}

/** Entfernt gelegentlich abgelaufene Sessions. */
export async function pruneSessions() {
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
