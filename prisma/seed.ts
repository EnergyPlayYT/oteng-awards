// Legt den Admin aus ADMIN_USERNAME/ADMIN_PASSWORD an bzw. setzt dessen Passwort neu,
// und erstellt das erste Event mit den Standardkategorien.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (username && password) {
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.admin.upsert({ where: { username }, update: { passwordHash }, create: { username, passwordHash } });
    console.log(`✔ Admin "${username}" angelegt/aktualisiert (Passwort als bcrypt-Hash gespeichert).`);
  } else {
    console.log("ℹ ADMIN_USERNAME/ADMIN_PASSWORD nicht gesetzt – Admin wird übersprungen.");
  }

  const existing = await prisma.votingEvent.findFirst();
  if (!existing) {
    await prisma.votingEvent.create({
      data: {
        id: "initial",
        categories: {
          create: [
            { name: "Mod of the Year", abbreviation: "MOTY", description: "Der Hauptpreis: der Moderator, der die Community das ganze Jahr zusammengehalten hat.", priority: 1 },
            { name: "Chatter of the Year", abbreviation: "COTY", description: "Die Stimme des Chats – präsent, witzig, unvergesslich.", priority: 2 },
            { name: "Clipper of the Year", abbreviation: "CLOTY", description: "Wer hat die legendärsten Momente des Jahres festgehalten?", priority: 3 },
          ],
        },
      },
    });
    console.log("✔ Erstes Event mit Standardkategorien angelegt.");
  }
}

main().finally(() => prisma.$disconnect());
