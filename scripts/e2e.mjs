// End-to-End-Test gegen eine laufende Instanz im Entwicklungsmodus (TWITCH_MOCK=true)
// mit FRISCHER Datenbank (Event im Status SETUP).
// Nutzung: node scripts/e2e.mjs [http://localhost:3000]
import assert from "node:assert/strict";

const BASE = process.argv[2] || "http://localhost:3000";
const ADMIN_USER = process.env.ADMIN_USERNAME || "Admin";
const ADMIN_PASS = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASS) {
  console.error("ADMIN_PASSWORD als Umgebungsvariable setzen.");
  process.exit(1);
}

let passed = 0;
const step = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}\n    ${e.message}`);
    process.exit(1);
  }
};

class Client {
  cookies = new Map();
  async req(path, { method = "GET", json, origin = true, redirect = "manual" } = {}) {
    const headers = {};
    if (json !== undefined) headers["Content-Type"] = "application/json";
    if (origin && method !== "GET") headers.Origin = BASE;
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(BASE + path, { method, headers, body: json !== undefined ? JSON.stringify(json) : undefined, redirect });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const k = pair.slice(0, i), v = pair.slice(i + 1);
      if (v) this.cookies.set(k, v);
      else this.cookies.delete(k);
    }
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text; }
    return { status: res.status, body, headers: res.headers };
  }
}

const admin = new Client();
const anon = new Client();

console.log(`\nE2E gegen ${BASE}\n`);

await step("Admin-Login mit falschem Passwort wird abgelehnt", async () => {
  const r = await admin.req("/api/admin/login", { method: "POST", json: { username: ADMIN_USER, password: "falsch" } });
  assert.equal(r.status, 401);
});
await step("Admin-Endpunkte ohne Login sind gesperrt", async () => {
  assert.equal((await anon.req("/api/admin/overview")).status, 401);
  assert.equal((await anon.req("/api/admin/event", { method: "POST", json: { action: "start" } })).status, 401);
});
await step("Requests ohne Origin werden blockiert (CSRF)", async () => {
  const r = await admin.req("/api/admin/login", { method: "POST", json: { username: ADMIN_USER, password: ADMIN_PASS }, origin: false });
  assert.equal(r.status, 403);
});
await step("Admin-Login funktioniert", async () => {
  const r = await admin.req("/api/admin/login", { method: "POST", json: { username: ADMIN_USER, password: ADMIN_PASS } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(admin.cookies.has("oa_admin"));
});

let ov = (await admin.req("/api/admin/overview")).body;
if (ov.event.status === "REVEAL" && !ov.reveal?.finale) {
  // Abgebrochene Verleihung eines früheren Laufs zu Ende führen
  if (ov.reveal.paused) await admin.req("/api/admin/reveal", { method: "POST", json: { action: "resume" } });
  for (let i = 0; i < 200 && !ov.reveal.finale; i++) {
    const r = ov.reveal;
    const action = r.categoryIndex < 0 ? "start" : r.revealedCount < ov.results.categories[r.categoryIndex].groups.length ? "next" : "nextCategory";
    await admin.req("/api/admin/reveal", { method: "POST", json: { action } });
    ov = (await admin.req("/api/admin/overview")).body;
  }
}
if (ov.event.status === "REVEAL" && ov.reveal?.finale) {
  await step("Vorheriges Event abgeschlossen → „Neues Event“ anlegen", async () => {
    const oldId = ov.event.id;
    const r = await admin.req("/api/admin/event", { method: "POST", json: { action: "newEvent" } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    ov = (await admin.req("/api/admin/overview")).body;
    assert.notEqual(ov.event.id, oldId);
    assert.equal(ov.stats.ballots, 0, "Neues Event startet ohne Stimmen");
    assert.ok(ov.categories.some((c) => c.nominees.length > 0), "Kandidaten wurden übernommen");
  });
}
await step("Event im Status SETUP mit 3 Standardkategorien (Kandidaten geleert)", async () => {
  assert.equal(ov.event.status, "SETUP", "Event ist nicht in der Vorbereitung");
  for (const c of ov.categories) {
    if (!["MOTY", "COTY", "CLOTY"].includes(c.abbreviation)) {
      await admin.req(`/api/admin/categories/${c.id}`, { method: "DELETE" });
      continue;
    }
    for (const n of c.nominees) await admin.req(`/api/admin/categories/${c.id}/nominees/${n.id}`, { method: "DELETE" });
  }
  ov = (await admin.req("/api/admin/overview")).body;
  assert.deepEqual(ov.categories.map((c) => c.abbreviation), ["MOTY", "COTY", "CLOTY"]);
  assert.equal(ov.stats.nominations, 0);
});

let soty;
await step("Kategorie anlegen, bearbeiten, löschen", async () => {
  let r = await admin.req("/api/admin/categories", { method: "POST", json: { name: "Streamer of the Year", abbreviation: "SOTY", description: "Der herausragendste Streamer des Jahres." } });
  assert.equal(r.status, 201);
  soty = r.body;
  r = await admin.req(`/api/admin/categories/${soty.id}`, { method: "PATCH", json: { name: "Streamer des Jahres", abbreviation: "SDJ", description: "" } });
  assert.equal(r.body.name, "Streamer des Jahres");
  assert.equal(r.body.description, null);
  r = await admin.req("/api/admin/categories", { method: "POST", json: { name: "x" } });
  assert.equal(r.status, 400);
  r = await admin.req(`/api/admin/categories/${soty.id}`, { method: "DELETE" });
  assert.equal(r.status, 200);
});

const cat = Object.fromEntries(ov.categories.map((c) => [c.abbreviation, c.id]));
const nominees = { MOTY: ["Alpha", "Bravo", "Charlie"], COTY: ["Alpha", "Delta"], CLOTY: ["Echo", "Foxtrot", "Golf", "Hotel"] };

await step("Twitch-Suche liefert Ergebnisse", async () => {
  const r = await admin.req("/api/admin/twitch/search?q=Mustafa123");
  assert.equal(r.status, 200);
  assert.ok(r.body.results.length > 0);
  assert.equal(r.body.results[0].displayName, "Mustafa123");
});

await step("Kandidaten hinzufügen (auch in mehreren Kategorien)", async () => {
  for (const [abbr, names] of Object.entries(nominees)) {
    for (const name of names) {
      const { body } = await admin.req(`/api/admin/twitch/search?q=${name}`);
      const r = await admin.req(`/api/admin/categories/${cat[abbr]}/nominees`, { method: "POST", json: { twitchId: body.results[0].twitchId } });
      assert.equal(r.status, 201, JSON.stringify(r.body));
    }
  }
});
await step("Doppelter Kandidat in derselben Kategorie wird abgelehnt", async () => {
  const r = await admin.req(`/api/admin/categories/${cat.MOTY}/nominees`, { method: "POST", json: { twitchId: "mock_alpha" } });
  assert.equal(r.status, 409);
});
await step("Kandidat entfernen und erneut hinzufügen", async () => {
  ov = (await admin.req("/api/admin/overview")).body;
  const golf = ov.categories.find((c) => c.id === cat.CLOTY).nominees.find((n) => n.login === "golf");
  assert.equal((await admin.req(`/api/admin/categories/${cat.CLOTY}/nominees/${golf.id}`, { method: "DELETE" })).status, 200);
  assert.equal((await admin.req(`/api/admin/categories/${cat.CLOTY}/nominees`, { method: "POST", json: { twitchId: "mock_golf" } })).status, 201);
});
await step("Reveal-Priorität ändern (und ungültige Reihenfolge ablehnen)", async () => {
  let r = await admin.req("/api/admin/categories/reorder", { method: "POST", json: { order: [cat.COTY, cat.MOTY, cat.CLOTY] } });
  assert.equal(r.status, 200);
  r = await admin.req("/api/admin/categories/reorder", { method: "POST", json: { order: [cat.COTY, cat.MOTY] } });
  assert.equal(r.status, 400);
  r = await admin.req("/api/admin/categories/reorder", { method: "POST", json: { order: [cat.MOTY, cat.COTY, cat.CLOTY] } });
  ov = (await admin.req("/api/admin/overview")).body;
  assert.deepEqual(ov.categories.map((c) => c.abbreviation), ["MOTY", "COTY", "CLOTY"]);
});

ov = (await admin.req("/api/admin/overview")).body;
const nid = (abbr, login) => ov.categories.find((c) => c.id === cat[abbr]).nominees.find((n) => n.login === login).id;

const voter = async (name) => {
  const c = new Client();
  const r = await c.req(`/api/auth/twitch/login?mock=${name}`);
  assert.equal(r.status, 307, `Login ${name}: ${r.status}`);
  return c;
};

await step("Vor dem Start: keine Kandidaten öffentlich, Abstimmen unmöglich", async () => {
  const s = (await anon.req("/api/state")).body;
  assert.equal(s.status, "SETUP");
  assert.equal(s.voting, null);
  const v = await voter("early");
  const r = await v.req("/api/vote", { method: "POST", json: { selections: { [cat.MOTY]: nid("MOTY", "alpha") } } });
  assert.equal(r.status, 409);
});

// ───────────── Einsendungen und Clip-Kategorien
const subs = async () => (await admin.req("/api/admin/submissions")).body.submissions;
const post = (c, json) => c.req("/api/submissions", { method: "POST", json });
const act = (id, json) => admin.req(`/api/admin/submissions/${id}`, { method: "POST", json });
const RUN = Date.now().toString(36);
const slug = (n) => `Clip${n}${RUN}`;
const fanA = await voter(`fanA_${RUN}`);
const fanB = await voter(`fanB_${RUN}`);

await step("Einreichungsseite ist öffentlich lesbar, verrät aber keine Kandidaten; Einsenden nur mit Login", async () => {
  const r = await anon.req("/api/submissions");
  assert.equal(r.status, 200);
  assert.equal(r.body.open, true);
  assert.equal(r.body.categories.length, 3);
  assert.ok(!JSON.stringify(r.body).includes("alpha"));
  assert.equal((await post(anon, { type: "CATEGORY", name: "Anonym" })).status, 401);
  assert.equal((await anon.req("/api/submissions/twitch-search?q=abc")).status, 401);
  assert.equal((await anon.req("/api/admin/submissions")).status, 401);
  assert.equal((await fanA.req("/api/admin/submissions")).status, 401, "Zuschauer ist kein Admin");
});

await step("Kategorie-Vorschlag: speichern, Duplikate ablehnen, Übernahme genau einmal (auch parallel)", async () => {
  const body = { type: "CATEGORY", name: "Lurker of the Year", abbreviation: "LOTY", description: "Still, aber da.", reason: "Sonst sieht sie keiner." };
  assert.equal((await post(fanA, body)).status, 201);
  assert.equal((await post(fanA, { ...body, name: "lurker  of the YEAR" })).status, 409);
  assert.equal((await post(fanA, { type: "CATEGORY", name: "Mod of the Year" })).status, 409, "gibt es schon");
  assert.equal((await post(fanA, { type: "CATEGORY", name: "x" })).status, 400);
  const s = (await subs()).find((x) => x.title === "Lurker of the Year");
  assert.equal(s.status, "NEW");
  assert.equal(s.reason, body.reason);
  assert.equal(s.submitters[0].displayName, `fanA_${RUN}`);
  const burst = await Promise.all([1, 2, 3, 4].map(() => act(s.id, { action: "accept" })));
  assert.deepEqual(burst.map((r) => r.status).sort(), [200, 409, 409, 409]);
  ov = (await admin.req("/api/admin/overview")).body;
  const created = ov.categories.filter((c) => c.name === "Lurker of the Year");
  assert.equal(created.length, 1);
  assert.equal(created[0].description, body.description);
  assert.equal(created[0].type, "CANDIDATE");
  assert.equal((await act(s.id, { action: "reject" })).status, 409);
  assert.equal((await admin.req(`/api/admin/categories/${created[0].id}`, { method: "DELETE" })).status, 200);
});

await step("Kandidaten-Vorschlag: mehrere Zuschauer, Zähler, keine Doppelten, gemeinsame Übernahme", async () => {
  const zulu = { type: "CANDIDATE", categoryId: cat.COTY, twitchId: `mock_zulu${RUN}` };
  assert.equal((await post(fanA, zulu)).status, 201);
  assert.equal((await post(fanA, zulu)).status, 409);
  assert.equal((await post(fanB, zulu)).status, 201);
  assert.equal((await post(fanB, { ...zulu, twitchId: "mock_alpha" })).status, 409, "bereits nominiert");
  assert.equal((await post(fanB, { ...zulu, categoryId: "gibtsnicht" })).status, 404);
  let list = (await subs()).filter((x) => x.candidate?.login === `zulu${RUN}`);
  assert.equal(list.length, 1);
  assert.equal(list[0].proposals, 2);
  assert.equal(list[0].submitters.length, 2);
  assert.equal((await act(list[0].id, { action: "accept" })).status, 200);
  list = (await subs()).filter((x) => x.candidate?.login === `zulu${RUN}`);
  assert.deepEqual(list.map((x) => x.status), ["ACCEPTED"]);
  ov = (await admin.req("/api/admin/overview")).body;
  const z = ov.categories.find((c) => c.id === cat.COTY).nominees.filter((n) => n.login === `zulu${RUN}`);
  assert.equal(z.length, 1);
  await admin.req(`/api/admin/categories/${cat.COTY}/nominees/${z[0].id}`, { method: "DELETE" });
});

await step("Ablehnen: bleibt nachvollziehbar, kommt nicht ins Voting", async () => {
  await post(fanA, { type: "CANDIDATE", categoryId: cat.COTY, twitchId: `mock_nope${RUN}` });
  const s = (await subs()).find((x) => x.candidate?.login === `nope${RUN}`);
  assert.equal((await act(s.id, { action: "reject" })).status, 200);
  assert.equal((await act(s.id, { action: "accept" })).status, 409);
  assert.equal((await subs()).find((x) => x.id === s.id).status, "REJECTED");
  ov = (await admin.req("/api/admin/overview")).body;
  assert.ok(!JSON.stringify(ov.categories).includes(`nope${RUN}`));
});

await step("Clip-Einsendung: nur echte Twitch-Clips, Vorschau, Duplikat über die Clip-ID", async () => {
  const preview = (url) => fanA.req("/api/submissions/clip-preview", { method: "POST", json: { url } });
  assert.equal((await preview("https://www.youtube.com/watch?v=abc")).status, 400);
  assert.equal((await post(fanA, { type: "CLIP", url: "https://clips.twitch.tv.evil.com/X" })).status, 400);
  assert.equal((await preview("https://clips.twitch.tv/MissingClip")).status, 404);
  const p = await preview(`https://clips.twitch.tv/${slug("A")}`);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  for (const k of ["title", "creatorName", "thumbnailUrl", "duration", "twitchClipId"]) assert.ok(p.body.clip[k], k);
  for (const n of ["A", "B", "C"]) assert.equal((await post(fanA, { type: "CLIP", url: `https://clips.twitch.tv/${slug(n)}` })).status, 201);
  const dup = await post(fanB, { type: "CLIP", url: `https://www.twitch.tv/oteng77/clip/${slug("A")}?x=1` });
  assert.equal(dup.status, 409);
});

await step("Clip-Kategorien: anlegen, Clips übernehmen, hinzufügen, verschieben, entfernen", async () => {
  const mk = async (name, abbreviation) => (await admin.req("/api/admin/categories", { method: "POST", json: { name, abbreviation, type: "CLIP" } })).body;
  const main = await mk("Clip of the Year", "CLIP");
  const other = await mk("Funniest Clip", "FUN");
  assert.equal(main.type, "CLIP");
  cat.CLIP = main.id;
  const open = (await subs()).filter((x) => x.type === "CLIP" && x.status === "NEW" && x.clipUrl.includes(RUN));
  assert.equal(open.length, 3);
  assert.equal((await act(open[0].id, { action: "accept" })).status, 400, "Kategorie fehlt");
  assert.equal((await act(open[0].id, { action: "accept", categoryId: cat.MOTY })).status, 400, "keine Clip-Kategorie");
  for (const s of open) assert.equal((await act(s.id, { action: "accept", categoryId: main.id })).status, 200);
  assert.equal((await act(open[0].id, { action: "accept", categoryId: other.id })).status, 409, "keine zweite Übernahme");
  // Kandidat in Clip-Kategorie und umgekehrt sind ausgeschlossen
  assert.equal((await admin.req(`/api/admin/categories/${main.id}/nominees`, { method: "POST", json: { twitchId: "mock_x" } })).status, 400);
  assert.equal((await post(fanA, { type: "CANDIDATE", categoryId: main.id, twitchId: "mock_x" })).status, 400);
  const add = (id, n) => admin.req(`/api/admin/categories/${id}/clips`, { method: "POST", json: { url: `https://clips.twitch.tv/${slug(n)}` } });
  assert.equal((await add(main.id, "A")).status, 409, "Clip doppelt");
  assert.equal((await add(cat.MOTY, "D")).status, 400);
  const d = await add(main.id, "D");
  assert.equal(d.status, 201);
  const move = (from, to) => admin.req(`/api/admin/categories/${from}/clips/${d.body.id}`, { method: "PATCH", json: { targetCategoryId: to } });
  assert.equal((await move(main.id, cat.MOTY)).status, 400);
  assert.equal((await move(main.id, other.id)).status, 200);
  ov = (await admin.req("/api/admin/overview")).body;
  assert.equal(ov.categories.find((c) => c.id === main.id).clips.length, 3, "fehlgeschlagenes Verschieben verliert nichts");
  assert.deepEqual(ov.categories.find((c) => c.id === other.id).clips.map((c) => c.id), [d.body.id]);
  assert.equal((await admin.req(`/api/admin/categories/${other.id}/clips/${d.body.id}`, { method: "DELETE" })).status, 200);
  // leere Clip-Kategorie verhindert den Start
  assert.equal((await admin.req("/api/admin/event", { method: "POST", json: { action: "start" } })).status, 400);
  assert.equal((await admin.req(`/api/admin/categories/${other.id}`, { method: "DELETE" })).status, 200);
});

// Eine Einsendung bleibt offen, um die Sperre nach dem Start zu prüfen
await post(fanB, { type: "CANDIDATE", categoryId: cat.COTY, twitchId: "mock_toolate" });
ov = (await admin.req("/api/admin/overview")).body;
const clipId = (n) => ov.categories.find((c) => c.id === cat.CLIP).clips.find((c) => c.twitchClipId === slug(n)).id;

await step("Voting starten", async () => {
  const r = await admin.req("/api/admin/event", { method: "POST", json: { action: "start" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const s = (await anon.req("/api/state")).body;
  assert.equal(s.status, "VOTING");
  assert.equal(s.voting.length, 4);
  assert.equal(s.voting.find((c) => c.id === cat.CLIP).clips.length, 3);
});
await step("Nach dem Start ist die Konfiguration serverseitig gesperrt", async () => {
  assert.equal((await admin.req("/api/admin/categories", { method: "POST", json: { name: "Neu nach Start" } })).status, 423);
  assert.equal((await admin.req(`/api/admin/categories/${cat.MOTY}`, { method: "PATCH", json: { name: "Umbenannt" } })).status, 423);
  assert.equal((await admin.req(`/api/admin/categories/${cat.MOTY}`, { method: "DELETE" })).status, 423);
  assert.equal((await admin.req("/api/admin/categories/reorder", { method: "POST", json: { order: [cat.CLOTY, cat.COTY, cat.MOTY] } })).status, 423);
  assert.equal((await admin.req(`/api/admin/categories/${cat.MOTY}/nominees`, { method: "POST", json: { twitchId: "mock_zulu" } })).status, 423);
  assert.equal((await admin.req(`/api/admin/categories/${cat.MOTY}/nominees/${nid("MOTY", "alpha")}`, { method: "DELETE" })).status, 423);
  assert.equal((await admin.req("/api/admin/event", { method: "POST", json: { action: "start" } })).status, 409);
  const clips = `/api/admin/categories/${cat.CLIP}/clips`;
  assert.equal((await admin.req(clips, { method: "POST", json: { url: `https://clips.twitch.tv/${slug("E")}` } })).status, 423);
  assert.equal((await admin.req(`${clips}/${clipId("A")}`, { method: "DELETE" })).status, 423);
  assert.equal((await admin.req(`${clips}/${clipId("A")}`, { method: "PATCH", json: { targetCategoryId: cat.CLIP } })).status, 423);
  // Einsendungen und Übernahmen sind ebenfalls geschlossen
  for (const b of [{ type: "CATEGORY", name: "Zu spät" }, { type: "CANDIDATE", categoryId: cat.COTY, twitchId: "mock_y" }, { type: "CLIP", url: `https://clips.twitch.tv/${slug("F")}` }])
    assert.equal((await post(fanA, b)).status, 423);
  const open = (await subs()).find((x) => x.status === "NEW");
  assert.equal((await act(open.id, { action: "accept" })).status, 423);
  assert.equal((await anon.req("/api/submissions")).body.open, false);
});

await step("Nicht angemeldete Nutzer können nicht abstimmen", async () => {
  assert.equal((await anon.req("/api/vote", { method: "POST", json: { selections: {} } })).status, 401);
});

// Stimmverteilung: MOTY alpha 5, bravo 3, charlie 3 (Gleichstand Platz 2) | COTY alpha 6, delta 5 | CLOTY echo 4, foxtrot 4, golf 2, hotel 1
const plan = [];
for (let i = 0; i < 11; i++) {
  plan.push({
    MOTY: i < 5 ? "alpha" : i < 8 ? "bravo" : "charlie",
    COTY: i < 6 ? "alpha" : "delta",
    CLOTY: i < 4 ? "echo" : i < 8 ? "foxtrot" : i < 10 ? "golf" : "hotel",
    CLIP: i < 6 ? "A" : i < 9 ? "B" : "C",
  });
}
const sel = ({ CLIP: _, ...p }) => Object.fromEntries(Object.entries(p).map(([abbr, login]) => [cat[abbr], nid(abbr, login)]));
const ballot = (p) => ({ selections: sel(p), clipSelections: { [cat.CLIP]: clipId(p.CLIP) } });

await step("Unvollständige und manipulierte Stimmzettel werden abgelehnt", async () => {
  const v = await voter("cheater");
  let r = await v.req("/api/vote", { method: "POST", json: { selections: { [cat.MOTY]: nid("MOTY", "alpha") } } });
  assert.equal(r.status, 400);
  r = await v.req("/api/vote", { method: "POST", json: { selections: { ...sel(plan[0]), [cat.COTY]: nid("MOTY", "bravo") } } });
  assert.equal(r.status, 400, "Kandidat aus fremder Kategorie");
  r = await v.req("/api/vote", { method: "POST", json: { selections: { ...sel(plan[0]), bogus: "x" } } });
  assert.equal(r.status, 400);
  const bad = async (json, why) => assert.equal((await v.req("/api/vote", { method: "POST", json })).status, 400, why);
  await bad({ selections: sel(plan[0]) }, "Clip-Stimme fehlt");
  await bad({ selections: { ...sel(plan[0]), [cat.CLIP]: clipId("A") } }, "Clip als Kandidaten-Stimme");
  await bad({ selections: sel(plan[0]), clipSelections: { [cat.CLIP]: nid("MOTY", "alpha") } }, "Kandidat als Clip-Stimme");
  await bad({ selections: { [cat.MOTY]: nid("MOTY", "alpha"), [cat.COTY]: nid("COTY", "alpha") }, clipSelections: { [cat.CLIP]: clipId("A"), [cat.CLOTY]: nid("CLOTY", "echo") } }, "Kategorie unter falscher Stimmart");
  assert.equal((await v.req("/api/me")).body.hasVoted, false);
});

await step("11 Nutzer stimmen ab; 8 parallele Doppel-Requests ergeben genau 1 Stimme", async () => {
  const voters = await Promise.all(plan.map((_, i) => voter(`viewer${i}`)));
  // viewer0 feuert 8 identische Requests gleichzeitig
  const burst = await Promise.all(Array.from({ length: 8 }, () => voters[0].req("/api/vote", { method: "POST", json: ballot(plan[0]) })));
  const ok = burst.filter((r) => r.status === 200).length;
  assert.equal(ok, 1, `Erfolgreiche Requests: ${ok} (${burst.map((r) => r.status)})`);
  assert.ok(burst.filter((r) => r.status !== 200).every((r) => r.status === 409 || r.status === 429));
  const rest = await Promise.all(voters.slice(1).map((v, i) => v.req("/api/vote", { method: "POST", json: ballot(plan[i + 1]) })));
  assert.ok(rest.every((r) => r.status === 200), rest.map((r) => JSON.stringify(r.body)).join());
  const day = 24 * 3600 * 1000;
  const fresh = (cd) => cd && cd.remainingMs > day - 120_000 && cd.remainingMs <= day;
  assert.ok(fresh(rest[0].body.cooldown), `Cooldown nach dem Vote: ${JSON.stringify(rest[0].body)}`);
  const me = (await voters[3].req("/api/me")).body;
  assert.equal(me.hasVoted, true);
  assert.ok(fresh(me.cooldown), JSON.stringify(me.cooldown));
  const again = await voters[3].req("/api/vote", { method: "POST", json: ballot(plan[0]) });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, "COOLDOWN");
  assert.ok(fresh(again.body.cooldown));
});

await step("Cooldown bleibt nach Abmelden und erneutem Login (an die Twitch-ID gebunden)", async () => {
  const relogin = await voter("viewer3");
  const me = (await relogin.req("/api/me")).body;
  assert.equal(me.hasVoted, true);
  assert.ok(me.cooldown.remainingMs > 23 * 3600 * 1000);
  const r = await relogin.req("/api/vote", { method: "POST", json: ballot(plan[0]) });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "COOLDOWN");
});

await step("Öffentlicher Zustand verrät keine Stimmenzahlen", async () => {
  const s = (await anon.req("/api/state")).body;
  assert.ok(!JSON.stringify(s).includes('"votes"'));
  ov = (await admin.req("/api/admin/overview")).body;
  assert.equal(ov.stats.ballots, 11);
  assert.equal(ov.liveCounts[`${cat.CLIP}:${clipId("A")}`], 6);
});

await step("Voting beenden – danach keine Stimmen mehr möglich", async () => {
  assert.equal((await admin.req("/api/admin/event", { method: "POST", json: { action: "end" } })).status, 200);
  const late = await voter("latecomer");
  const r = await late.req("/api/vote", { method: "POST", json: ballot(plan[0]) });
  assert.equal(r.status, 409);
  const s = (await anon.req("/api/state")).body;
  assert.equal(s.status, "CLOSED");
  assert.equal(s.reveal, null, "Keine Ergebnisse vor dem Reveal");
  assert.ok(!JSON.stringify(s).includes('"votes"'));
});

await step("Reveal-Aktionen erst im Reveal-Modus; Reveal-Modus aktivieren", async () => {
  assert.equal((await admin.req("/api/admin/reveal", { method: "POST", json: { action: "start" } })).status, 409);
  assert.equal((await admin.req("/api/admin/event", { method: "POST", json: { action: "reveal" } })).status, 200);
  const s = (await anon.req("/api/state")).body;
  assert.equal(s.status, "REVEAL");
  assert.equal(s.reveal.categoryIndex, -1);
  assert.ok(!JSON.stringify(s).includes('"votes"'));
});

await step("SSE-Stream liefert den Live-Zustand", async () => {
  const ctrl = new AbortController();
  const res = await fetch(BASE + "/api/stream", { signal: ctrl.signal });
  assert.equal(res.headers.get("content-type")?.split(";")[0], "text/event-stream");
  const reader = res.body.getReader();
  let buf = "";
  const deadline = Date.now() + 5000;
  while (!buf.includes("event: state") && Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += new TextDecoder().decode(value);
  }
  ctrl.abort();
  assert.ok(buf.includes("event: state"));
  assert.ok(buf.includes('"status":"REVEAL"'));
});

const reveal = (action, expected) => admin.req("/api/admin/reveal", { method: "POST", json: { action, expected } });
const pub = async () => (await anon.req("/api/state")).body.reveal;

const stage = (json) => admin.req("/api/admin/reveal", { method: "POST", json });
await step("Clip-Kategorie: gleiche Reveal-Mechanik, nur enthüllte Clips öffentlich und abspielbar", async () => {
  assert.equal((await reveal("start")).status, 200);
  let p = await pub();
  assert.equal(p.category.type, "CLIP");
  assert.equal(p.category.name, "Clip of the Year");
  assert.ok(!JSON.stringify(p).includes(RUN), "noch kein Clip sichtbar");
  const order = [];
  for (const n of ["C", "B", "A"]) {
    assert.equal((await stage({ action: "playClip", clipId: clipId(n) })).status, 409, "vor der Enthüllung nicht abspielbar");
    assert.equal((await reveal("next")).status, 200);
    p = await pub();
    const g = p.category.revealed.at(-1);
    order.push([g.place, g.votes, g.clips[0].twitchClipId]);
    if (n !== "A") assert.ok(!JSON.stringify(p).includes(slug("A")), "Gewinner-Clip bleibt geheim");
  }
  assert.deepEqual(order, [[3, 2, slug("C")], [2, 3, slug("B")], [1, 6, slug("A")]]);
  assert.equal((await stage({ action: "playClip", clipId: clipId("A") })).status, 200);
  assert.equal((await pub()).playingClip.twitchClipId, slug("A"));
  assert.equal((await stage({ action: "stopClip" })).status, 200);
  assert.equal((await pub()).playingClip, null);
  await stage({ action: "playClip", clipId: clipId("B") });
  assert.equal((await anon.req("/api/admin/reveal", { method: "POST", json: { action: "stopClip" } })).status, 401);
  assert.equal((await reveal("nextCategory")).status, 200);
  assert.equal((await pub()).playingClip, null, "nächster Schritt beendet den Clip");
});

await step("Reihenfolge: Clipper → Chatter → Mod; Plätze vom letzten zum ersten", async () => {
  let p = await pub();
  assert.equal(p.category.name, "Clipper of the Year");
  assert.equal(p.category.revealed.length, 0);

  // Kategorie nicht überspringbar
  assert.equal((await reveal("nextCategory")).status, 409);
  // veralteter Stand wird abgelehnt (Doppelklick-Schutz)
  assert.equal((await reveal("next", { categoryIndex: 1, revealedCount: 5, finale: false })).status, 409);

  const seen = [];
  for (let i = 0; i < 3; i++) {
    assert.equal((await reveal("next")).status, 200);
    p = await pub();
    const g = p.category.revealed.at(-1);
    seen.push(`${g.place}:${g.votes}:${g.nominees.map((n) => n.login).join("+")}`);
  }
  // CLOTY: echo 4, foxtrot 4 (geteilter 1. Platz), golf 2, hotel 1
  assert.deepEqual(seen, ["4:1:hotel", "3:2:golf", "1:4:echo+foxtrot"]);
  assert.equal(p.category.complete, true);
  assert.equal((await reveal("next")).status, 409);

  assert.equal((await reveal("nextCategory")).status, 200);
  p = await pub();
  assert.equal(p.category.name, "Chatter of the Year");
  assert.equal(p.winners.length, 2);
  await reveal("next");
  await reveal("next");
  p = await pub();
  assert.deepEqual(p.category.revealed.map((g) => [g.place, g.votes]), [[2, 5], [1, 6]]);
  assert.equal((await reveal("nextCategory")).status, 200);
  p = await pub();
  assert.equal(p.category.name, "Mod of the Year");
  await reveal("next");
  p = await pub();
  // MOTY: bravo 3 + charlie 3 → geteilter 2. Platz wird ZUSAMMEN enthüllt
  assert.deepEqual(p.category.revealed.map((g) => [g.place, g.votes, g.nominees.length]), [[2, 3, 2]]);
  assert.ok(!JSON.stringify(p.category).includes("alpha"), "MOTY-Gewinner darf noch nicht sichtbar sein");
});

await step("Pause/Fortsetzen und Zurück", async () => {
  assert.equal((await reveal("pause")).status, 200);
  assert.equal((await pub()).paused, true);
  assert.equal((await reveal("next")).status, 409);
  assert.equal((await reveal("resume")).status, 200);
  assert.equal((await reveal("back")).status, 200);
  assert.equal((await pub()).category.revealedCount, 0);
  await reveal("next");
});

await step("Gewinner-Enthüllung und Abschluss", async () => {
  await reveal("next");
  let p = await pub();
  const w = p.category.revealed.at(-1);
  assert.equal(w.place, 1);
  assert.equal(w.votes, 5);
  assert.equal(w.nominees[0].login, "alpha");
  assert.equal((await reveal("nextCategory")).status, 200);
  p = await pub();
  assert.equal(p.finale, true);
  assert.deepEqual(p.winners.map((x) => x.categoryName), ["Clip of the Year", "Clipper of the Year", "Chatter of the Year", "Mod of the Year"]);
});

await step("Admin-Abmeldung beendet die Session", async () => {
  await admin.req("/api/admin/logout", { method: "POST" });
  assert.equal((await admin.req("/api/admin/overview")).status, 401);
});

console.log(`\n  ${passed} Schritte erfolgreich.\n`);
