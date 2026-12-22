# OTENG AWARD'S

Die Twitch-Voting-Plattform mit Admin-Dashboard und cinematischer Live-Preisverleihung.

| Ansicht | URL | Zweck |
|---|---|---|
| User-Ansicht | `/` | Warten, Twitch-Login, Voting, Dankesbildschirm |
| Einsendungen | `/einreichen` | Zuschauer schlagen vor Votingstart Kategorien, Kandidaten und Twitch-Clips vor |
| Bühne (OBS) | `/reveal` | Öffentliche Präsentation, 1920 × 1080, ohne Steuerelemente |
| Admin-Login | `/admin/login` | Zugang zum Kontrollzentrum |
| Admin-Dashboard | `/admin` | Kategorien, Kandidaten, Reveal-Priorität, Voting starten/beenden |
| Einsendungen prüfen | `/admin/einsendungen` | Vorschläge filtern, ins Voting übernehmen oder ablehnen |
| Testbereich | `/admin/test` | Einsendung, Voting und Show mit lokalen Testdaten durchspielen (schreibt nie in die Datenbank) |
| OBS-Testbühne | `/reveal/test?sound=1` | Automatische Testshow mit erfundenen Daten |
| Reveal-Steuerung | `/admin/reveal` | Enthüllung Schritt für Schritt steuern (mit Live-Vorschau) |

---

## 1. Technik im Überblick

- **Next.js 16 (App Router) + React 19 + TypeScript**, Tailwind CSS 4, eigene CSS-Animationen
- **PostgreSQL + Prisma 6** (Migrationen in `prisma/migrations`)
- **Echtzeit:** Server-Sent Events (`/api/stream`). Pro Serverprozess fragt *ein* Poller einmal pro Sekunde eine Versionsnummer ab und pusht Änderungen an alle Zuschauer. Mehrere Instanzen bleiben über die Datenbank synchron. Clients verbinden automatisch neu und fallen notfalls auf Polling zurück.
- **Auth:**
  - Zuschauer: offizieller Twitch-OAuth (Authorization-Code-Flow). Code-Tausch, Token-Validierung und Profilabruf passieren serverseitig; das Twitch-Token wird direkt danach widerrufen und **nie gespeichert**.
  - Admin: Benutzername + Passwort, gespeichert nur als **bcrypt-Hash** in der Tabelle `Admin`.
  - Sessions: zufälliges Token im HttpOnly-Cookie, in der DB nur dessen SHA-256-Hash. Admin-Cookie `SameSite=Strict`.
  - Alle schreibenden Endpunkte prüfen zusätzlich den `Origin`-Header (CSRF-Schutz) und sind rate-limitiert.

### Sicherheitsgarantien (serverseitig durchgesetzt)

| Regel | Umsetzung |
|---|---|
| Ein Twitch-Account stimmt höchstens alle 24 Stunden ab | Tabelle `VoteCooldown(eventId, voterTwitchId)`: Prüfen und Setzen in einer `INSERT … ON CONFLICT … WHERE`-Anweisung mit der Uhr der Datenbank; lokal per `VOTE_COOLDOWN_SECONDS` verkürzbar (nicht in Produktion) |
| Eine Stimme pro Kategorie | Unique-Index `Vote(eventId, voterTwitchId, categoryId)` |
| Eine Clip-Stimme pro Clip-Kategorie | Unique-Index `ClipVote(eventId, voterTwitchId, categoryId)`, getrennt von Kandidatenstimmen |
| Einsendungen nur vor dem Start, jede nur einmal übernommen | Row-Lock auf dem Event + Status der Einsendung |
| Keine doppelten Clips | Eindeutige Twitch-Clip-ID, Angaben kommen immer direkt von Twitch |
| Alle Stimmen werden atomar gespeichert | Ballot + alle Votes in einer DB-Transaktion |
| Kein Rennen zwischen „Voting beenden“ und eingehenden Stimmen | Row-Lock auf dem Event (`FOR UPDATE` / `FOR SHARE`) |
| Keine Änderungen nach Votingstart | Jede Konfigurationsänderung prüft den Status unter Row-Lock → HTTP 423 |
| Konfiguration eingefroren | Snapshot in `VotingEvent.config` beim Start |
| Keine vorzeitigen Ergebnisse | Öffentliche Endpunkte liefern nur bereits enthüllte Platzierungen |
| Kein versehentliches Überspringen | Reveal-State-Machine + „expected state“ gegen Doppelklicks |
| Gleichstände | Geteilte Plätze (1, 1, 3 …), gemeinsam enthüllt, keine erfundene Reihenfolge |
| Kandidatendaten | Werden bei jeder Nominierung direkt von Twitch geladen, nie vom Client übernommen |

---

## 2. Twitch-Developer-Anwendung einrichten

1. Öffne <https://dev.twitch.tv/console/apps> und melde dich an (Zwei-Faktor-Authentifizierung muss im Twitch-Account aktiv sein).
2. **„Register Your Application“**
   - **Name:** z. B. `Oteng Awards` (muss twitchweit eindeutig sein)
   - **OAuth Redirect URLs:** exakt die Callback-URL deiner Seite:
     - lokal: `http://localhost:3000/api/auth/twitch/callback`
     - live: `https://DEINE-DOMAIN/api/auth/twitch/callback`
     - Beide dürfen gleichzeitig eingetragen sein (bis zu 10 URLs).
   - **Category:** `Website Integration`
   - **Client Type:** `Confidential`
3. Nach dem Speichern: **„Manage“** → **Client-ID** kopieren, **„New Secret“** erzeugen und kopieren.
4. In `.env` eintragen:
   ```env
   TWITCH_CLIENT_ID="..."
   TWITCH_CLIENT_SECRET="..."
   APP_URL="https://DEINE-DOMAIN"   # ohne Slash am Ende
   ```

Wichtig: Die Callback-URL wird aus `APP_URL` gebildet (`<APP_URL>/api/auth/twitch/callback`) und muss **zeichengenau** mit der Eintragung bei Twitch übereinstimmen (http/https, Port, kein Slash am Ende).

Es werden keine OAuth-Scopes angefordert – für Benutzername, Profilbild und Twitch-ID ist keiner nötig. Die Kandidatensuche im Admin-Panel nutzt ein App-Access-Token (Client-Credentials) gegen die offizielle Helix-API (`/users` und `/search/channels`).

---

## 3. Lokal installieren und starten

Voraussetzung: **Node.js 20+** (getestet mit 22).

```powershell
cd oteng-awards
npm install
Copy-Item .env.example .env   # dann .env ausfüllen
```

### Datenbank

**Variante A – ohne Installation (empfohlen für lokal):** ein echtes PostgreSQL als npm-Paket. In einem eigenen Terminal:

```powershell
npm run db:local
```

Läuft auf `postgresql://postgres:postgres@localhost:5433/oteng` (Daten in `.pgdata/`).

**Variante B:** eigenes PostgreSQL / Supabase / Neon – `DATABASE_URL` in `.env` setzen.

### Tabellen anlegen und Admin erstellen

```powershell
npm run db:migrate
npm run db:seed
```

`db:seed` legt den Admin aus `ADMIN_USERNAME` / `ADMIN_PASSWORD` an (nur als bcrypt-Hash) sowie das erste Event mit den Kategorien *Mod of the Year*, *Chatter of the Year* und *Clipper of the Year*. Erneutes Ausführen setzt das Admin-Passwort auf den Wert aus `.env` zurück.

> Danach ist die Datenbank maßgeblich – du kannst `ADMIN_PASSWORD` aus der Umgebung entfernen. Ohne Seed wird der Admin beim ersten Login-Versuch automatisch aus den Umgebungsvariablen angelegt.

### Starten

```powershell
npm run dev
```

→ <http://localhost:3000>

### Ohne Twitch-App testen (nur lokal)

Mit `TWITCH_MOCK="true"` in `.env` simuliert die App Login und Kandidatensuche (Testnamen, generierte Avatare). Dieser Modus ist bei `NODE_ENV=production` **technisch deaktiviert**, egal was in der Variable steht.

---

## 4. Ablauf einer Verleihung

1. **Einsendungen** (`/admin/einsendungen`): Vorschläge der Zuschauer übernehmen oder ablehnen. Mit dem Votingstart schließt das Formular.
2. **Vorbereitung** (`/admin`): Kategorien anlegen (Typ *Kandidaten* oder *Clips*) und bearbeiten, Clips per Link hinzufügen, Kandidaten über das **+** suchen und hinzufügen, unter **Reveal Priority** die Reihenfolge festlegen (oben = wichtigste Kategorie = großes Finale).
3. **Voting starten:** Übersicht prüfen und bestätigen. Ab jetzt ist alles eingefroren; Zuschauer sehen die Abstimmung live, ohne neu zu laden.
4. **Voting beenden:** Ergebnisse werden endgültig berechnet, bleiben aber geheim. Zuschauer sehen „Voting beendet“.
5. **Reveal-Modus starten** → `/admin/reveal` öffnen (am besten auf einem zweiten Gerät/Monitor).
6. Steuerung: **Reveal starten** → pro Kategorie **Nächste Enthüllung** (letzter Platz zuerst, Gewinner zuletzt mit eigener Sequenz) → **Nächste Kategorie** (erst möglich, wenn alles enthüllt ist) → **Abschluss zeigen**.
   - Bereits enthüllte Clips lassen sich über **Clip auf der Bühne** groß abspielen.
   - Tastatur: `Leertaste`/`→` weiter, `←` zurück, `P` Pause.
   - Der Fortschritt liegt in der Datenbank: Browser-Neustart oder Reload verliert nichts.
7. Danach kann über **Neues Event** die nächste Ausgabe vorbereitet werden (Kategorien und Kandidaten werden übernommen, das alte Event bleibt archiviert).

Die Ergebnisse sind im Dashboard hinter „Anzeigen“ verborgen (Spoilerschutz, falls du deinen Bildschirm streamst).

---

## 5. OBS einrichten

1. Quelle hinzufügen → **Browser**
2. URL: `https://DEINE-DOMAIN/reveal` (optional mit Sound: `/reveal?sound=1`)
3. Breite **1920**, Höhe **1080**
4. Optional: „Audio über OBS steuern“ aktivieren (für `?sound=1`), „Quelle aktualisieren, wenn Szene aktiv wird“ kann aus bleiben – die Bühne synchronisiert sich selbst.

Die Bühne rendert intern immer auf 1920 × 1080 und skaliert verlustfrei auf jede Fenstergröße. Sie enthält keine Steuerelemente und erhält vom Server nur bereits enthüllte Daten. Nach einem Reload zeigt sie den aktuellen Stand ohne die Spannungssequenz erneut abzuspielen.

---

## 6. Deployment

Die App braucht einen **dauerhaft laufenden Node-Server** (wegen der Server-Sent Events) und eine PostgreSQL-Datenbank. Gut geeignet: **Railway, Render, Fly.io** oder ein eigener VPS.

### Vercel + Neon (kostenlos, aktuelle Live-Version)

Live: <https://oteng-awards.vercel.app> · Admin: `/admin` · OBS: `/reveal`

- `vercel.json`: Region `fra1` (Frankfurt), Build über `npm run vercel-build` (wendet Prisma-Migrationen über `DATABASE_URL_UNPOOLED` an).
- Datenbank: Neon Postgres (Free) über den Vercel Marketplace; Prisma nutzt zur Laufzeit `POSTGRES_PRISMA_URL`.
- Env in Vercel: `APP_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (sensitive), `NEXT_PUBLIC_REALTIME_MODE=poll`, `NEXT_PUBLIC_TWITCH_CHANNEL_URL`, später `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`.
- Neu deployen: `vercel deploy --prod` (oder `vercel git connect` für Auto-Deploy bei jedem Push).

### Netlify (Alternative)


- `netlify.toml` ist enthalten. Die Datenbank ist **Netlify Database** (Postgres): Sie wird automatisch bereitgestellt, weil `@netlify/database` installiert ist, und die Migrationen aus `netlify/database/migrations/` werden bei jedem Deploy angewendet. Prisma liest die Verbindung aus `NETLIFY_DB_URL`.
- Live-Updates laufen dort per Polling (`NEXT_PUBLIC_REALTIME_MODE=poll`). `/api/state` wird 1 Sekunde im Netlify-CDN gecacht, sodass die Function auch bei vielen Zuschauern nur ~1× pro Sekunde läuft.
- Umgebungsvariablen in Netlify: `APP_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (Secret), `NEXT_PUBLIC_TWITCH_CHANNEL_URL`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`.
- Neue Datenbank-Änderungen: Prisma-Migration erzeugen **und** die SQL-Datei zusätzlich nach `netlify/database/migrations/` kopieren (Zeitstempel-Präfix, nie bestehende Dateien ändern).
- Unter Windows lokal mit `netlify deploy --build` zu bauen scheitert an Symlink-Rechten; deshalb auf Netlify bauen lassen (Git-Anbindung im Netlify-Dashboard oder Upload ohne lokalen Build).

### Beispiel Railway / Render

1. Repository verbinden, Root-Verzeichnis `oteng-awards`.
2. PostgreSQL-Datenbank hinzufügen (oder Supabase/Neon), `DATABASE_URL` setzen.
3. Umgebungsvariablen: `APP_URL`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_TWITCH_CHANNEL_URL`. **Kein** `TWITCH_MOCK`.
4. Build-Befehl: `npm install && npm run build`
5. Start-Befehl: `npm run db:migrate && npm start`
6. Bei Twitch die Callback-URL `https://DEINE-DOMAIN/api/auth/twitch/callback` eintragen.
7. Einmal unter `/admin/login` anmelden (legt den Admin an), danach `ADMIN_PASSWORD` entfernen.

### Eigener Server (VPS)

```bash
npm ci && npm run build
npm run db:migrate
npm start            # Port 3000; dahinter z. B. nginx/Caddy mit HTTPS
```

Bei nginx für `/api/stream` das Buffering deaktivieren (die App sendet `X-Accel-Buffering: no`, das reicht in der Regel).

### Hinweise

- **Supabase:** Für Migrationen die *direkte* Verbindung (Port 5432) verwenden; für den Betrieb geht auch der Pooler mit `?pgbouncer=true`.
- **Vercel / Serverless:** funktioniert grundsätzlich (SSE verbindet nach Function-Timeouts automatisch neu, Fallback-Polling greift), ist aber für ein Live-Event weniger robust; das Rate-Limiting ist dort pro Instanz.
- HTTPS ist Pflicht in Produktion; Cookies werden automatisch `Secure`, sobald `APP_URL` mit `https://` beginnt.

---

## 7. Tests

```powershell
npm test          # Unit-Tests: Ranking, Gleichstände, Reveal-Reihenfolge, State-Machine, Datenschutz der Projektion
npm run typecheck
```

End-to-End gegen einen laufenden Dev-Server mit `TWITCH_MOCK="true"`:

```powershell
$env:ADMIN_PASSWORD = "dein-admin-passwort"; node scripts/e2e.mjs http://localhost:3000
```

Der E2E-Lauf prüft u. a.: Admin-Login, geschützte Endpunkte, CSRF-Schutz, Kategorien anlegen/bearbeiten/löschen, Kandidaten suchen/hinzufügen/entfernen, Duplikate, Priorisierung, serverseitige Sperre nach Start, abgelehnte manipulierte Stimmzettel, **8 parallele Doppel-Requests → genau 1 Stimme**, Voting-Ende, keine Ergebnislecks, SSE, komplette Reveal-Reihenfolge inkl. geteilter Plätze, Pause/Zurück, Gewinner und Finale. Er ist wiederholbar: Eine abgeschlossene Verleihung wird automatisch per „Neues Event“ abgelöst.

---

## 8. Projektstruktur

```
prisma/
  schema.prisma          Datenmodell (User, Admin, Session, VotingEvent, Category,
                         Nominee, CategoryNominee, Clip, CategoryClip, Submission,
                         Ballot, Vote, ClipVote, RevealState)
  migrations/            SQL-Migrationen
  seed.ts                Admin + erstes Event
src/lib/
  event.ts               Geschäftslogik & Transaktionen (Locks, Voting, Reveal)
  results.ts             Ranking & Gleichstände (rein, getestet)
  reveal.ts              Reveal-State-Machine + öffentliche Projektion (rein, getestet)
  submissions.ts         Einsendungen: prüfen, speichern, übernehmen, ablehnen
  testrun.ts             Testlauf für den Admin-Testbereich (rein, getestet)
  clip-url.ts            Twitch-Clip-Links erkennen
  realtime.ts            SSE-Verteiler
  twitch.ts              OAuth + Helix-API
  session.ts, http.ts    Sessions, Fehlerbehandlung, CSRF, Rate-Limit
src/app/
  page.tsx, HomeClient   User-Ansicht
  einreichen/            Einsende-Formular
  reveal/                Bühne (OBS)
  admin/                 Login, Dashboard, Reveal-Steuerung
  api/                   alle Endpunkte
tests/                   Unit-Tests
scripts/                 lokale DB, E2E-Test
```
