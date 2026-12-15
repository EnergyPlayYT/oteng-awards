"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Backdrop } from "@/components/Backdrop";
import { WordmarkInline } from "@/components/Wordmark";
import { api, Avatar, ConfirmModal, ErrorNote, Modal, Spinner } from "@/components/ui";
import { TypeBadge } from "@/components/clips";
import { TwitchUserPicker, type TwitchResult } from "@/components/TwitchUserPicker";
import type { CategoryType, ConfigCategory, NomineeInfo } from "@/lib/types";
import { entryCount, groupSize, isClipCategory, placeTone, revealOrder } from "@/lib/results";
import { CategoryClips } from "./CategoryClips";
import { StatusPill, useAdminOverview, useToast } from "./shared";
import type { AdminOverviewDTO } from "./types";

export default function AdminDashboard({ adminName }: { adminName: string }) {
  const router = useRouter();
  const { data, error, refresh } = useAdminOverview();
  const toast = useToast();

  const logout = async () => {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    router.replace("/admin/login");
  };

  /** Führt eine Admin-Aktion aus und lädt danach neu. */
  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    try {
      await fn();
      if (okMsg) toast.ok(okMsg);
      await refresh();
      return true;
    } catch (e) {
      toast.err(e);
      await refresh();
      return false;
    }
  };

  if (!data) {
    return (
      <>
        <Backdrop density={0.4} />
        <main className="relative z-10 grid min-h-dvh place-items-center text-[var(--color-gold)]">
          {error ? <ErrorNote>{error}</ErrorNote> : <Spinner />}
        </main>
      </>
    );
  }

  const locked = data.event.status !== "SETUP";

  return (
    <>
      <Backdrop density={0.35} intensity={0.7} />
      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-8">
        {/* Kopf */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <WordmarkInline />
            <span className="hidden text-stone-600 sm:inline">—</span>
            <span className="eyebrow hidden sm:inline">Admin Panel</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="/admin/einsendungen" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">
              Einsendungen
              {data.stats.openSubmissions > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--color-gold)] px-1.5 text-[0.65rem] tracking-normal text-black tabular-nums" aria-label={`${data.stats.openSubmissions} neu`}>
                  {data.stats.openSubmissions}
                </span>
              )}
            </a>
            <a href="/admin/test" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">Testbereich</a>
            <a href="/admin/leitfaden" target="_blank" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">Leitfaden ↗</a>
            <a href="/" target="_blank" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">User-Ansicht ↗</a>
            <a href="/reveal" target="_blank" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">Bühne /reveal ↗</a>
            <button onClick={logout} className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]" title={`Angemeldet als ${adminName}`}>
              Abmelden
            </button>
          </div>
        </header>

        <section className="mt-10">
          <h1 className="font-display gold-text text-3xl tracking-wide sm:text-5xl">OTENG AWARD&apos;S – ADMIN PANEL</h1>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <StatusPill status={data.event.status} />
            {locked && (
              <span className="text-xs tracking-wide text-stone-400">
                🔒 Konfiguration eingefroren{data.event.startedAt && ` seit ${new Date(data.event.startedAt).toLocaleString("de-DE")}`}
              </span>
            )}
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Kategorien" value={data.stats.categories} />
            <Stat label="Kandidaten" value={data.stats.nominees} hint={`${data.stats.nominations} Nominierungen${data.stats.clips ? ` · ${data.stats.clips} Clips` : ""}`} />
            <Stat label="Abgegebene Votes" value={data.stats.ballots} live={data.event.status === "VOTING"} />
            <Stat label="Registrierte Nutzer" value={data.stats.users} />
          </div>
        </section>

        <EventControl data={data} run={run} />

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <CategoriesSection data={data} locked={locked} run={run} />
          <div className="space-y-8">
            <PrioritySection data={data} locked={locked} run={run} />
            <ResultsSection data={data} />
          </div>
        </div>
      </main>
      {toast.node}
    </>
  );
}

function Stat({ label, value, hint, live }: { label: string; value: number; hint?: string; live?: boolean }) {
  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-[0.65rem] font-semibold tracking-[0.22em] text-stone-400 uppercase">{label}</span>
        {live && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400" />}
      </div>
      <div className="font-display gold-text mt-2 text-3xl sm:text-4xl">{value}</div>
      {hint && <div className="mt-1 text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

type Run = (fn: () => Promise<unknown>, okMsg?: string) => Promise<boolean>;

// ───────────────────────────────────────────── Event-Steuerung

function EventControl({ data, run }: { data: AdminOverviewDTO; run: Run }) {
  const [dialog, setDialog] = useState<null | "start" | "end" | "reveal" | "newEvent">(null);
  const [busy, setBusy] = useState(false);
  const status = data.event.status;
  const finale = data.reveal?.finale;

  const act = async (action: "start" | "end" | "reveal" | "newEvent", msg: string) => {
    setBusy(true);
    const ok = await run(() => api("/api/admin/event", { method: "POST", json: { action } }), msg);
    setBusy(false);
    if (ok) setDialog(null);
    if (ok && action === "reveal") window.location.href = "/admin/reveal";
  };

  const ordered = data.categories; // priority asc
  const problems = [
    ...(ordered.length === 0 ? ["Es gibt noch keine Kategorie."] : []),
    ...ordered.filter((c) => entryCount(c) === 0).map((c) => `„${c.name}“ hat keine ${isClipCategory(c) ? "Clips" : "Kandidaten"}.`),
  ];

  return (
    <section className="panel mt-10 p-5 sm:p-7">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="eyebrow">Voting-Steuerung</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-400">
            {status === "SETUP" && "Bereite Kategorien, Kandidaten, Clips und die Reveal-Reihenfolge vor. Mit dem Start wird alles eingefroren."}
            {status === "VOTING" && "Das Voting läuft. Zuschauer können jetzt abstimmen. Beende es, wenn du bereit für die Auswertung bist."}
            {status === "CLOSED" && "Das Voting ist beendet und die Ergebnisse sind berechnet – aber noch geheim. Starte den Reveal-Modus, wenn die Show beginnt."}
            {status === "REVEAL" && (finale ? "Die Verleihung ist abgeschlossen. Du kannst ein neues Event für die nächste Ausgabe anlegen." : "Der Reveal-Modus ist aktiv. Steuere die Enthüllung über das Reveal-Kontrollpanel.")}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:shrink-0 lg:justify-end">
          {(status === "SETUP" || status === "VOTING") && (
            <>
              <button className="btn btn-gold" disabled={status !== "SETUP"} onClick={() => setDialog("start")}>
                ▶ Voting starten
              </button>
              <button className="btn btn-danger" disabled={status !== "VOTING"} onClick={() => setDialog("end")}>
                ■ Voting beenden
              </button>
            </>
          )}
          {status === "CLOSED" && (
            <button className="btn btn-gold" onClick={() => setDialog("reveal")}>
              ✦ Reveal-Modus starten
            </button>
          )}
          {status === "REVEAL" && (
            <a className="btn btn-gold" href="/admin/reveal">
              ✦ Reveal-Kontrollpanel
            </a>
          )}
          {status === "REVEAL" && finale && (
            <button className="btn btn-ghost" onClick={() => setDialog("newEvent")}>
              Neues Event
            </button>
          )}
        </div>
      </div>

      {/* Start-Übersicht */}
      <ConfirmModal
        open={dialog === "start"}
        title="Voting starten"
        confirmLabel="Voting jetzt starten"
        busy={busy}
        width={680}
        onCancel={() => setDialog(null)}
        onConfirm={() => (problems.length ? undefined : act("start", "Das Voting ist gestartet."))}
      >
        <p>
          Mit dem Start wird die Abstimmung für alle angemeldeten Zuschauer freigeschaltet.{" "}
          <strong className="text-[var(--color-gold-light)]">
            Kategorien, Kandidaten, Clips und Reihenfolge können danach nicht mehr verändert werden.
          </strong>
        </p>
        {data.stats.openSubmissions > 0 && (
          <p className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-900/15 px-4 py-3 text-sm text-amber-100">
            Es gibt noch {data.stats.openSubmissions} unbearbeitete{data.stats.openSubmissions === 1 ? " Einsendung" : " Einsendungen"}.
            Nach dem Start können sie nicht mehr übernommen werden.
          </p>
        )}
        {problems.length > 0 && (
          <div className="mt-4">
            <ErrorNote>
              {problems.map((p) => (
                <div key={p}>{p}</div>
              ))}
            </ErrorNote>
          </div>
        )}
        <div className="mt-5 space-y-3">
          {ordered.map((c, i) => (
            <div key={c.id} className="rounded-2xl border border-white/5 bg-black/30 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-display text-lg text-[var(--color-gold)]">#{i + 1}</span>
                  <span className="font-semibold text-stone-100">{c.name}</span>
                  {c.abbreviation && <span className="text-xs text-stone-500">{c.abbreviation}</span>}
                </div>
                <span className="text-xs tracking-wider text-stone-400">{entryCount(c)} {isClipCategory(c) ? "Clips" : "Kandidaten"}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {c.nominees.map((n) => (
                  <span key={n.id} className="flex items-center gap-1.5 rounded-full bg-white/5 py-1 pl-1 pr-3 text-xs text-stone-300">
                    <Avatar src={n.avatarUrl} alt="" size={20} /> {n.displayName}
                  </span>
                ))}
                {c.clips?.map((x) => (
                  <span key={x.id} className="max-w-full truncate rounded-full bg-white/5 px-3 py-1 text-xs text-stone-300">▶ {x.title}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-stone-500">
          Enthüllungsreihenfolge: {revealOrder(ordered).map((c) => c.abbreviation || c.name).join(" → ")}
        </p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === "end"}
        title="Voting beenden?"
        confirmLabel="Voting endgültig beenden"
        danger
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => act("end", "Das Voting ist beendet. Ergebnisse wurden berechnet.")}
      >
        <p>
          Danach können keine weiteren Stimmen abgegeben werden und die Ergebnisse werden endgültig berechnet. Die
          Ergebnisse bleiben geheim, bis du sie im Reveal-Modus enthüllst.
        </p>
        <p className="mt-3 text-sm text-stone-400">Bisher abgegebene Votes: {data.stats.ballots}</p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === "reveal"}
        title="Reveal-Modus starten?"
        confirmLabel="Reveal-Modus aktivieren"
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => act("reveal", "Reveal-Modus aktiv.")}
      >
        <p>
          Die öffentliche Bühne unter <code className="text-[var(--color-gold-light)]">/reveal</code> wechselt in den
          Präsentationsmodus und zeigt den Eröffnungsbildschirm. Ergebnisse werden erst enthüllt, wenn du es im
          Kontrollpanel auslöst.
        </p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === "newEvent"}
        title="Neues Event anlegen?"
        confirmLabel="Neues Event anlegen"
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => act("newEvent", "Neues Event angelegt.")}
      >
        <p>
          Es wird ein neues Event in der Vorbereitungsphase angelegt. Kategorien, Kandidaten und Clips werden übernommen und
          können angepasst werden. Das abgeschlossene Event bleibt mit allen Stimmen in der Datenbank archiviert.
        </p>
      </ConfirmModal>
    </section>
  );
}

// ───────────────────────────────────────────── Kategorien & Kandidaten

function CategoriesSection({ data, locked, run }: { data: AdminOverviewDTO; locked: boolean; run: Run }) {
  const [editing, setEditing] = useState<ConfigCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<ConfigCategory | null>(null);
  const [searchFor, setSearchFor] = useState<ConfigCategory | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Verwaltung</p>
          <h2 className="font-serif mt-1 text-3xl text-stone-100">Kategorien, Kandidaten &amp; Clips</h2>
        </div>
        <button className="btn btn-gold" disabled={locked} onClick={() => setEditing("new")}>
          + Kategorie hinzufügen
        </button>
      </div>

      <div className="mt-6 space-y-5">
        {data.categories.length === 0 && (
          <div className="panel p-8 text-center text-stone-400">Noch keine Kategorien. Lege die erste an.</div>
        )}
        {data.categories.map((c) => (
          <article key={c.id} className="panel p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm text-[var(--color-gold)]">#{c.priority}</span>
                  <h3 className="font-display gold-text text-xl tracking-wide sm:text-2xl">{c.name}</h3>
                  <TypeBadge type={c.type} />
                  {c.abbreviation && (
                    <span className="rounded-md border border-[var(--hairline)] px-2 py-0.5 text-[0.65rem] font-bold tracking-[0.2em] text-[var(--color-gold-light)]">
                      {c.abbreviation}
                    </span>
                  )}
                </div>
                {c.description && <p className="mt-2 text-sm text-stone-400">{c.description}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]" disabled={locked} onClick={() => setEditing(c)}>
                  Bearbeiten
                </button>
                <button className="btn btn-danger !min-h-10 !px-4 !text-[0.68rem]" disabled={locked} onClick={() => setDeleting(c)}>
                  Löschen
                </button>
              </div>
            </div>

            {isClipCategory(c) ? (
              <CategoryClips category={c} categories={data.categories} locked={locked} run={run} />
            ) : (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {c.nominees.map((n) => (
                <NomineeTile
                  key={n.id}
                  nominee={n}
                  locked={locked}
                  onRemove={() =>
                    run(
                      () => api(`/api/admin/categories/${c.id}/nominees/${n.id}`, { method: "DELETE" }),
                      `${n.displayName} entfernt.`,
                    )
                  }
                />
              ))}
              {!locked && (
                <button
                  onClick={() => setSearchFor(c)}
                  className="group flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--hairline)] text-[var(--color-gold)] transition hover:border-[var(--color-gold)] hover:bg-[rgba(212,175,55,0.06)]"
                  aria-label={`Kandidat zu ${c.name} hinzufügen`}
                >
                  <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--hairline)] text-2xl transition group-hover:scale-110">+</span>
                  <span className="text-[0.65rem] font-bold tracking-[0.2em] uppercase">Kandidat</span>
                </button>
              )}
            </div>
            )}
            {locked && !isClipCategory(c) && c.nominees.length === 0 && <p className="mt-3 text-sm text-stone-500">Keine Kandidaten.</p>}
          </article>
        ))}
      </div>

      <CategoryEditor
        key={editing === "new" ? "new" : editing?.id ?? "none"}
        target={editing}
        busy={busy}
        onClose={() => setEditing(null)}
        onSave={async (body) => {
          setBusy(true);
          const ok = await run(
            () =>
              editing === "new"
                ? api("/api/admin/categories", { method: "POST", json: body })
                : api(`/api/admin/categories/${(editing as ConfigCategory).id}`, { method: "PATCH", json: body }),
            editing === "new" ? "Kategorie angelegt." : "Kategorie gespeichert.",
          );
          setBusy(false);
          if (ok) setEditing(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleting)}
        title="Kategorie löschen?"
        confirmLabel="Endgültig löschen"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          const ok = await run(() => api(`/api/admin/categories/${deleting.id}`, { method: "DELETE" }), "Kategorie gelöscht.");
          setBusy(false);
          if (ok) setDeleting(null);
        }}
      >
        <p>
          Die Kategorie <strong className="text-[var(--color-gold-light)]">„{deleting?.name}“</strong> und alle ihre
          {deleting && isClipCategory(deleting) ? " Clip-Zuordnungen" : " Nominierungen"} ({deleting ? entryCount(deleting) : 0}) werden gelöscht. Das kann nicht rückgängig gemacht werden.
        </p>
      </ConfirmModal>

      <NomineeSearch
        category={searchFor}
        onClose={() => setSearchFor(null)}
        onAdd={(r) =>
          run(
            () => api(`/api/admin/categories/${searchFor!.id}/nominees`, { method: "POST", json: { twitchId: r.twitchId } }),
            `${r.displayName} wurde zu „${searchFor!.name}“ hinzugefügt.`,
          )
        }
      />
    </section>
  );
}

function NomineeTile({ nominee, locked, onRemove }: { nominee: NomineeInfo; locked: boolean; onRemove: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="relative flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-2xl border border-white/5 bg-black/35 p-3 text-center">
      <Avatar src={nominee.avatarUrl} alt={nominee.displayName} size={64} />
      <span className="w-full truncate text-sm font-semibold text-stone-100">{nominee.displayName}</span>
      <span className="-mt-1.5 w-full truncate text-[0.7rem] text-stone-500">@{nominee.login}</span>
      {!locked && (
        <button
          onClick={() => (confirm ? onRemove() : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          className={`absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full px-2 text-xs transition ${
            confirm ? "bg-red-600 text-white" : "bg-white/5 text-stone-400 hover:bg-red-600/70 hover:text-white"
          }`}
          aria-label={`${nominee.displayName} entfernen`}
        >
          {confirm ? "Entfernen?" : "✕"}
        </button>
      )}
    </div>
  );
}

function CategoryEditor({
  target,
  busy,
  onClose,
  onSave,
}: {
  target: ConfigCategory | "new" | null;
  busy: boolean;
  onClose: () => void;
  onSave: (body: { name: string; abbreviation: string; description: string; type?: CategoryType }) => void;
}) {
  const initial = target && target !== "new" ? target : null;
  // Neue Kategorie: zuerst die Art wählen, dann das Formular
  const [type, setType] = useState<CategoryType | null>(initial ? (initial.type ?? "CANDIDATE") : null);
  const [name, setName] = useState(initial?.name ?? "");
  const [abbreviation, setAbbr] = useState(initial?.abbreviation ?? "");
  const [description, setDesc] = useState(initial?.description ?? "");
  if (target === "new" && !type) {
    return (
      <Modal open onClose={onClose} labelledBy="cat-type" width={720}>
        <h2 id="cat-type" className="font-display gold-text text-2xl tracking-wide">Was für eine Kategorie?</h2>
        <div className="hairline my-5" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TypeChoice
            icon="♛"
            title="Kandidaten-Kategorie"
            text="Zuschauer stimmen für eine Person ab. Du nominierst Twitch-Accounts."
            example="z. B. Mod of the Year"
            onClick={() => setType("CANDIDATE")}
          />
          <TypeChoice
            clip
            icon="▶"
            title="Clip-Kategorie"
            text="Zuschauer stimmen für einen Twitch-Clip ab. Clips sind direkt abspielbar."
            example="z. B. Clip of the Year"
            onClick={() => setType("CLIP")}
          />
        </div>
        <div className="mt-6 flex justify-end">
          <button className="btn btn-ghost" onClick={onClose}>Abbrechen</button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal open={Boolean(target)} onClose={busy ? undefined : onClose} labelledBy="cat-edit">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ name, abbreviation, description, ...(initial ? {} : { type: type! }) });
        }}
      >
        <h2 id="cat-edit" className="font-display gold-text text-2xl tracking-wide">
          {initial ? "Kategorie bearbeiten" : type === "CLIP" ? "Neue Clip-Kategorie" : "Neue Kandidaten-Kategorie"}
        </h2>
        <div className="mt-3 flex items-center gap-3">
          <TypeBadge type={type ?? undefined} />
          {!initial && (
            <button type="button" className="text-xs text-stone-500 hover:text-[var(--color-gold-light)]" onClick={() => setType(null)} disabled={busy}>
              Art ändern
            </button>
          )}
        </div>
        <div className="hairline my-5" />
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="cn">Name der Kategorie *</label>
            <input id="cn" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={type === "CLIP" ? "Clip of the Year" : "Streamer of the Year"} required minLength={2} maxLength={60} autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="ca">Abkürzung (optional)</label>
            <input id="ca" className="field" value={abbreviation} onChange={(e) => setAbbr(e.target.value)} placeholder={type === "CLIP" ? "CLIP" : "SOTY"} maxLength={12} />
          </div>
          <div>
            <label className="label" htmlFor="cd">Beschreibung (optional)</label>
            <textarea id="cd" className="field min-h-24 resize-y" value={description} onChange={(e) => setDesc(e.target.value)} placeholder={type === "CLIP" ? "Der legendärste Moment des Jahres." : "Der herausragendste Streamer des Jahres."} maxLength={240} />
          </div>
        </div>
        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Abbrechen</button>
          <button className="btn btn-gold" disabled={busy || name.trim().length < 2}>
            {busy && <Spinner />} Speichern
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TypeChoice({ icon, title, text, example, clip, onClick }: { icon: string; title: string; text: string; example: string; clip?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-start rounded-3xl border p-6 text-left transition hover:-translate-y-1 ${
        clip
          ? "border-violet-300/30 bg-gradient-to-b from-violet-500/15 to-black/40 hover:border-violet-300/70"
          : "border-[var(--hairline)] bg-gradient-to-b from-[rgba(212,175,55,0.14)] to-black/40 hover:border-[var(--color-gold)]"
      }`}
    >
      <span className={`grid h-14 w-14 place-items-center border text-2xl ${clip ? "rounded-xl border-violet-300/40 text-violet-200" : "rounded-full border-[var(--color-gold)] text-[var(--color-gold-light)]"}`} aria-hidden>
        {icon}
      </span>
      <span className="font-serif mt-5 text-2xl text-stone-100">{title}</span>
      <span className="mt-2 text-sm leading-relaxed text-stone-400">{text}</span>
      <span className="mt-4 text-xs text-stone-500">{example}</span>
    </button>
  );
}

function NomineeSearch({
  category,
  onClose,
  onAdd,
}: {
  category: ConfigCategory | null;
  onClose: () => void;
  onAdd: (r: TwitchResult) => Promise<boolean>;
}) {
  const [selected, setSelected] = useState<TwitchResult | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => setSelected(null), [category?.id]);

  return (
    <Modal open={Boolean(category)} onClose={adding ? undefined : onClose} width={600} labelledBy="ns-title">
      <p className="eyebrow">{category?.name}</p>
      <h2 id="ns-title" className="font-display gold-text mt-2 mb-5 text-2xl tracking-wide">Twitch-Nutzer suchen</h2>
      <TwitchUserPicker
        key={category?.id}
        endpoint="/api/admin/twitch/search"
        existing={new Set(category?.nominees.map((n) => n.twitchId))}
        selected={selected}
        onSelect={setSelected}
        autoFocus
      />
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button className="btn btn-ghost" onClick={onClose} disabled={adding}>Schließen</button>
        <button
          className="btn btn-gold"
          disabled={!selected || adding}
          onClick={async () => {
            if (!selected) return;
            setAdding(true);
            const ok = await onAdd(selected);
            setAdding(false);
            if (ok) onClose();
          }}
        >
          {adding && <Spinner />} Kandidat hinzufügen
        </button>
      </div>
    </Modal>
  );
}

// ───────────────────────────────────────────── Reveal-Priorität

function PrioritySection({ data, locked, run }: { data: AdminOverviewDTO; locked: boolean; run: Run }) {
  const [order, setOrder] = useState(data.categories.map((c) => c.id));
  const [dragId, setDragId] = useState<string | null>(null);
  const serverOrder = data.categories.map((c) => c.id).join(",");

  useEffect(() => {
    setOrder(serverOrder ? serverOrder.split(",") : []);
  }, [serverOrder]);

  const byId = new Map(data.categories.map((c) => [c.id, c]));
  const items = order.map((id) => byId.get(id)).filter(Boolean) as ConfigCategory[];

  const commit = async (next: string[]) => {
    setOrder(next);
    await run(() => api("/api/admin/categories/reorder", { method: "POST", json: { order: next } }));
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    void commit(next);
  };

  return (
    <section className="panel p-5 sm:p-6">
      <p className="eyebrow">Reveal Priority</p>
      <p className="mt-2 text-xs leading-relaxed text-stone-400">
        Oben = wichtigste Kategorie. Bei der Verleihung wird die Reihenfolge umgedreht: die unterste Kategorie wird
        zuerst, die oberste zuletzt enthüllt.
      </p>
      <ol className="mt-5 space-y-2">
        {items.map((c, i) => (
          <li
            key={c.id}
            draggable={!locked}
            onDragStart={() => setDragId(c.id)}
            onDragEnd={() => setDragId(null)}
            onDragOver={(e) => {
              if (!dragId || dragId === c.id) return;
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (!dragId || dragId === c.id) return;
              const next = order.filter((x) => x !== dragId);
              next.splice(next.indexOf(c.id) + (order.indexOf(dragId) < order.indexOf(c.id) ? 1 : 0), 0, dragId);
              setDragId(null);
              void commit(next);
            }}
            className={`flex items-center gap-3 rounded-2xl border bg-black/35 p-2.5 pl-3 transition ${
              dragId === c.id ? "border-[var(--color-gold)] opacity-60" : "border-white/5"
            } ${!locked ? "cursor-grab active:cursor-grabbing" : ""}`}
          >
            <span className={`font-display w-7 text-center text-lg ${i === 0 ? "gold-text" : "text-stone-400"}`}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-stone-100">{c.name}</span>
              <span className="block text-[0.65rem] tracking-[0.15em] text-stone-500 uppercase">
                {isClipCategory(c) && <span className="text-violet-300/80">▶ Clips · </span>}
                Enthüllung {items.length - i}. von {items.length}
                {i === 0 && " · Finale"}
              </span>
            </span>
            <button className="icon-btn" disabled={locked || i === 0} onClick={() => move(i, -1)} aria-label="Nach oben">↑</button>
            <button className="icon-btn" disabled={locked || i === items.length - 1} onClick={() => move(i, 1)} aria-label="Nach unten">↓</button>
          </li>
        ))}
      </ol>
      {locked && <p className="mt-4 text-xs text-stone-500">🔒 Seit dem Votingstart nicht mehr änderbar.</p>}
    </section>
  );
}

// ───────────────────────────────────────────── Ergebnisse (nur Admin, spoilergeschützt)

function ResultsSection({ data }: { data: AdminOverviewDTO }) {
  const [show, setShow] = useState(false);
  const status = data.event.status;
  if (status === "SETUP") return null;

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow">{status === "VOTING" ? "Zwischenstand" : "Ergebnisse"}</p>
        <button className="btn btn-ghost !min-h-9 !px-3 !text-[0.62rem]" onClick={() => setShow((s) => !s)}>
          {show ? "Verbergen" : "Anzeigen"}
        </button>
      </div>
      <p className="mt-2 text-xs text-stone-500">
        Spoilerschutz: Ergebnisse sind standardmäßig verborgen, damit sie nicht versehentlich im Stream erscheinen.
      </p>
      {show && (
        <div className="mt-5 space-y-5">
          {status === "VOTING" &&
            data.categories.map((c) => {
              const rows = (isClipCategory(c)
                ? (c.clips ?? []).map((x) => ({ id: x.id, label: x.title }))
                : c.nominees.map((x) => ({ id: x.id, label: x.displayName }))
              )
                .map((n) => ({ n, v: data.liveCounts?.[`${c.id}:${n.id}`] ?? 0 }))
                .sort((a, b) => b.v - a.v);
              return (
                <div key={c.id}>
                  <div className="text-sm font-semibold text-[var(--color-gold-light)]">{c.name}</div>
                  <ul className="mt-2 space-y-1">
                    {rows.map(({ n, v }) => (
                      <li key={n.id} className="flex justify-between text-sm text-stone-300">
                        <span className="truncate">{n.label}</span>
                        <span className="tabular-nums text-stone-400">{v}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          {status !== "VOTING" &&
            data.results &&
            [...data.results.categories].reverse().map((c) => (
              <div key={c.id}>
                <div className="text-sm font-semibold text-[var(--color-gold-light)]">
                  {c.name} <span className="text-xs font-normal text-stone-500">· {c.totalVotes} Stimmen</span>
                </div>
                <ul className="mt-2 space-y-1">
                  {[...c.groups].reverse().flatMap((g) =>
                    (g.clips?.length
                      ? g.clips.map((x) => ({ id: x.id, label: x.title }))
                      : g.nominees.map((x) => ({ id: x.id, label: x.displayName }))
                    ).map((n) => (
                      <li key={n.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className={`w-14 shrink-0 font-bold ${toneClass(g.place)}`}>
                          {g.place}.{groupSize(g) > 1 && "="}
                        </span>
                        <span className="flex-1 truncate text-stone-300">{n.label}</span>
                        <span className="tabular-nums text-stone-400">{g.votes}</span>
                      </li>
                    )),
                  )}
                </ul>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}

function toneClass(place: number) {
  const t = placeTone(place);
  return t === "gold" ? "text-[var(--color-gold)]" : t === "silver" ? "text-[var(--color-silver)]" : t === "bronze" ? "text-[var(--color-bronze)]" : "text-white";
}
