// Setzt das Passwort eines Admins neu (nur bcrypt-Hash in der DB) und meldet
// alle bestehenden Admin-Sitzungen ab. Das Passwort wird verdeckt eingegeben.
//
// Lokal:       node scripts/set-admin-password.mjs
// Live (Vercel): powershell -File scripts/set-admin-password-live.ps1
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";

// Optional: --env-file <pfad> (z. B. von `vercel env pull`), sonst .env im Projekt
const envArg = process.argv.indexOf("--env-file");
const envFile = envArg > -1 ? process.argv[envArg + 1] : ".env";
const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const url = env.POSTGRES_PRISMA_URL || env.DATABASE_URL;
if (!url) {
  console.error(`Keine Datenbank-URL in ${envFile} gefunden.`);
  process.exit(1);
}

// Ein gemeinsamer Eingabepuffer: funktioniert mit Tastatur (verdeckt) und mit Pipes.
let pending = "";
let waiter = null;
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  pending += chunk;
  waiter?.();
});

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    if (hidden && stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    let value = "";
    const drain = () => {
      while (pending.length) {
        const ch = pending[0];
        pending = pending.slice(1);
        if (ch === "\r" || ch === "\n") {
          if (ch === "\r" && pending[0] === "\n") pending = pending.slice(1);
          waiter = null;
          if (hidden && stdin.isTTY) stdin.setRawMode(false);
          stdin.pause();
          process.stdout.write("\n");
          return resolve(value);
        }
        if (ch === "\u0003") process.exit(130); // Strg+C
        if (ch === "\u007f" || ch === "\b") {
          if (value.length) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        value += ch;
        process.stdout.write(hidden ? "*" : ch);
      }
    };
    waiter = drain;
    drain();
  });
}

const prisma = new PrismaClient({ datasourceUrl: url });
try {
  const admins = await prisma.admin.findMany({ select: { username: true } });
  console.log(`Ziel-Datenbank: ${new URL(url.replace(/^postgres(ql)?:/, "http:")).hostname}`);
  console.log(`Vorhandene Admins: ${admins.map((a) => a.username).join(", ") || "(keine)"}`);

  const username = (await ask("Benutzername [Admin]: ")).trim() || "Admin";
  const pw1 = await ask("Neues Passwort (mind. 12 Zeichen): ", true);
  if (pw1.length < 12) throw new Error("Passwort zu kurz – mindestens 12 Zeichen.");
  const pw2 = await ask("Passwort wiederholen: ", true);
  if (pw1 !== pw2) throw new Error("Die Passwörter stimmen nicht überein.");

  const passwordHash = await bcrypt.hash(pw1, 12);
  const admin = await prisma.admin.upsert({
    where: { username },
    update: { passwordHash },
    create: { username, passwordHash },
  });
  const { count } = await prisma.session.deleteMany({ where: { adminId: admin.id } });
  console.log(`\n✓ Passwort für "${username}" gesetzt. ${count} alte Admin-Sitzung(en) abgemeldet.`);
} catch (e) {
  console.error(`\n✗ ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
