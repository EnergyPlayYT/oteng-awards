// Startet eine lokale PostgreSQL-Instanz ohne Installation (nur für Entwicklung).
// Daten liegen in ./.pgdata und bleiben zwischen Neustarts erhalten.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(".pgdata");
const port = Number(process.env.LOCAL_DB_PORT || 5433);
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
});

const fresh = !existsSync(path.join(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("oteng");
console.log(`\n  Lokale Datenbank läuft:  postgresql://postgres:postgres@localhost:${port}/oteng\n  Beenden mit Strg+C\n`);

const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
