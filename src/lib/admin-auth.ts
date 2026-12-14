import "server-only";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

// Fester Dummy-Hash: auch bei unbekanntem Benutzernamen wird bcrypt ausgeführt,
// damit die Antwortzeit keine Rückschlüsse erlaubt.
let dummyHash: string | null = null;
const getDummyHash = async () => (dummyHash ??= await bcrypt.hash("oteng-dummy-password", 12));

/**
 * Legt den ersten Admin aus den Umgebungsvariablen an, falls noch keiner existiert.
 * Das Passwort wird nur als bcrypt-Hash gespeichert.
 */
export async function ensureBootstrapAdmin() {
  const count = await prisma.admin.count();
  if (count > 0) return;
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return;
  await prisma.admin.upsert({
    where: { username },
    update: {},
    create: { username, passwordHash: await bcrypt.hash(password, 12) },
  });
}

export async function verifyAdmin(username: string, password: string) {
  await ensureBootstrapAdmin();
  const admin = await prisma.admin.findUnique({ where: { username } });
  const ok = await bcrypt.compare(password, admin?.passwordHash ?? (await getDummyHash()));
  return ok && admin ? admin : null;
}
