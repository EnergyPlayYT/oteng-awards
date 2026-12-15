"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Voting } from "@/app/HomeClient";
import { SubmitForms, type OnSubmit } from "@/app/einreichen/SubmitClient";
import { Backdrop } from "@/components/Backdrop";
import { ClipThumb } from "@/components/clips";
import { api, Avatar, ErrorNote, Spinner } from "@/components/ui";
import { WordmarkInline } from "@/components/Wordmark";
import { entryCount, isClipCategory } from "@/lib/results";
import { acceptTestSubmission, applyTestReveal, createTestRun, simulateVotes, TEST_AVATAR, testState, type TestRun, type TestSubmission } from "@/lib/testrun";
import type { ClipInfo, NomineeInfo } from "@/lib/types";
import { RevealPanel, type RevealRequest } from "../reveal/RevealControl";
import { useToast } from "../shared";
import type { AdminOverviewDTO } from "../types";
import { useTestRun } from "./useTestRun";

type Step = "submit" | "vote" | "show";
const STEPS: { id: Step; title: string; text: string }[] = [
  { id: "submit", title: "1. Einsendung", text: "Vorschlagen und übernehmen" },
  { id: "vote", title: "2. Voting", text: "Abstimmen wie ein Zuschauer" },
  { id: "show", title: "3. Show", text: "Enthüllung, Clips und OBS" },
];
const ENDPOINTS = { search: "/api/admin/twitch/search", clip: "/api/admin/test" };
const VIEWER = { twitchId: "testzuschauer", login: "testzuschauer", displayName: "Testzuschauer", avatarUrl: TEST_AVATAR };
const DRAFT_KEY = `oa-draft:testlauf:${VIEWER.twitchId}`;

/**
 * Testbereich: spielt Einsendung, Voting und Show mit den echten Komponenten durch.
 * Alles bleibt in diesem Browser. Event, Stimmen und öffentliche Bühne werden nie berührt.
 */
export default function TestLab() {
  const { run, ready, update, save } = useTestRun();
  const [step, setStep] = useState<Step>("submit");
  const [error, setError] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);

  const go = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const rebuild = useCallback(async () => {
    setBuilding(true);
    setError(null);
    try {
      const [overview, samples] = await Promise.all([
        api<AdminOverviewDTO>("/api/admin/overview"),
        api<{ clips: ClipInfo[] }>("/api/admin/test").catch(() => ({ clips: [] as ClipInfo[] })),
      ]);
      localStorage.removeItem(DRAFT_KEY);
      save(createTestRun(overview.categories, samples.clips.length >= 2 ? samples.clips : undefined));
      setStep("submit");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Der Testlauf konnte nicht angelegt werden.");
    } finally {
      setBuilding(false);
    }
  }, [save]);

  // Beim ersten Öffnen automatisch aufbauen
  const missing = ready && !run;
  useEffect(() => {
    if (missing) void rebuild();
  }, [missing, rebuild]);

  return (
    <>
      <Backdrop density={0.3} intensity={0.6} />
      <main className="relative z-10 mx-auto min-h-dvh max-w-7xl px-4 pb-24 pt-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <WordmarkInline />
            <span className="eyebrow hidden sm:inline">Testbereich</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]" onClick={rebuild} disabled={building}>↺ Test neu starten</button>
            <a href="/admin" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">← Dashboard</a>
          </div>
        </header>

        <h1 className="font-display gold-text mt-10 text-3xl tracking-wide sm:text-5xl">TESTBEREICH</h1>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-stone-400">
          Hier spielst du den ganzen Ablauf gefahrlos durch. Der Test arbeitet mit einer Kopie deiner Kategorien und bleibt in diesem
          Browser. Das echte Event, die Stimmen und die öffentliche Bühne ändern sich dadurch nicht.
        </p>

        <nav className="mt-8 grid gap-3 sm:grid-cols-3" aria-label="Testschritte">
          {STEPS.map((s) => (
            <button
              key={s.id}
              onClick={() => go(s.id)}
              aria-current={step === s.id ? "step" : undefined}
              className={`rounded-2xl border px-5 py-4 text-left transition ${
                step === s.id ? "border-[var(--color-gold)] bg-[rgba(212,175,55,0.1)]" : "border-white/10 bg-black/40 hover:border-[var(--hairline)]"
              }`}
            >
              <span className="block font-bold text-stone-100">{s.title}</span>
              <span className="mt-0.5 block text-xs text-stone-400">{s.text}</span>
            </button>
          ))}
        </nav>

        <div className="mt-6"><ErrorNote>{error}</ErrorNote></div>
        {!run || building ? (
          !error && <div className="grid min-h-[40dvh] place-items-center text-[var(--color-gold)]"><Spinner /></div>
        ) : step === "submit" ? (
          <SubmitStep run={run} update={update} onNext={() => go("vote")} />
        ) : step === "vote" ? (
          <VoteStep run={run} update={update} onNext={() => go("show")} />
        ) : (
          <ShowStep run={run} update={update} />
        )}
      </main>
    </>
  );
}

type StepProps = { run: TestRun; update: (change: (r: TestRun) => TestRun) => void; onNext: () => void };

// ───────────────────────────────────────────── 1. Einsendung

function SubmitStep({ run, update, onNext }: StepProps) {
  const toast = useToast();

  const submit: OnSubmit = async (body, message, picked) => {
    let sub: Omit<TestSubmission, "id" | "status">;
    if (body.type === "CATEGORY") {
      const name = body.name.trim();
      const description = body.description.trim() || null;
      sub = {
        title: name,
        detail: body.reason.trim() || description || "Neue Kategorie",
        entry: { type: "CATEGORY", name, abbreviation: body.abbreviation.trim() || null, description },
      };
    } else if (body.type === "CANDIDATE") {
      const nominee = picked as Omit<NomineeInfo, "id">;
      sub = {
        title: nominee.displayName,
        detail: `für ${run.categories.find((c) => c.id === body.categoryId)?.name ?? "?"}`,
        entry: { type: "CANDIDATE", categoryId: body.categoryId, nominee: { ...nominee, id: nominee.twitchId } },
      };
    } else {
      const clip = picked as Omit<ClipInfo, "id">;
      if (run.inbox.some((s) => s.entry.type === "CLIP" && s.entry.clip.twitchClipId === clip.twitchClipId)) {
        throw new Error("Dieser Clip wurde bereits eingereicht.");
      }
      sub = { title: clip.title, detail: `Clip von ${clip.creatorName}`, entry: { type: "CLIP", clip: { ...clip, id: clip.twitchClipId } } };
    }
    update((r) => ({ ...r, inbox: [{ ...sub, id: crypto.randomUUID(), status: "NEW" }, ...r.inbox] }));
    toast.ok(`Test: ${message}`);
  };

  const decide = (id: string, accept: boolean) => {
    try {
      update((r) =>
        accept ? acceptTestSubmission(r, id) : { ...r, inbox: r.inbox.map((s) => (s.id === id ? { ...s, status: "REJECTED" } : s)) },
      );
      toast.ok(accept ? "Ins Test-Voting übernommen." : "Testeinsendung abgelehnt.");
    } catch (e) {
      toast.err(e);
    }
  };

  return (
    <section className="mt-8">
      <p className="eyebrow">So sieht es der Zuschauer</p>
      <p className="mt-2 text-sm text-stone-400">
        Clips und Kandidaten werden dabei wirklich bei Twitch abgefragt. So siehst du, ob die Verbindung funktioniert.
      </p>
      <div className="-mt-6">
        <SubmitForms categories={run.categories.map((c) => ({ ...c, type: c.type ?? "CANDIDATE" }))} onSubmit={submit} endpoints={ENDPOINTS} />
      </div>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <div>
          <p className="eyebrow">Eingegangen ({run.inbox.length})</p>
          {run.inbox.length === 0 && <p className="mt-4 text-sm text-stone-500">Noch nichts eingereicht. Wähle oben eine Art aus.</p>}
          <ul className="mt-4 space-y-3">
            {run.inbox.map((s) => (
              <li key={s.id} className="panel p-4">
                <div className="relative flex items-center gap-3">
                  {s.entry.type === "CLIP" && <ClipThumb clip={{ ...s.entry.clip, duration: null }} className="w-24 shrink-0 !rounded-lg" />}
                  {s.entry.type === "CANDIDATE" && <Avatar src={s.entry.nominee.avatarUrl} alt="" size={44} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-stone-100">{s.title}</span>
                    <span className="block truncate text-xs text-stone-400">{s.detail}</span>
                  </span>
                  {s.status !== "NEW" && <span className="text-xs text-stone-400">{s.status === "ACCEPTED" ? "✓ Übernommen" : "Abgelehnt"}</span>}
                </div>
                {s.status === "NEW" && (
                  <div className="relative mt-4 flex flex-wrap gap-2">
                    <button className="btn btn-gold !min-h-10 !px-4 !text-[0.65rem]" onClick={() => decide(s.id, true)}>Ins Test-Voting übernehmen</button>
                    <button className="btn btn-danger !min-h-10 !px-4 !text-[0.65rem]" onClick={() => decide(s.id, false)}>Ablehnen</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="eyebrow">Im Test-Voting</p>
          <ul className="mt-4 space-y-2">
            {run.categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-black/35 px-4 py-3 text-sm">
                <span className="truncate text-stone-100">{c.name}</span>
                <span className="shrink-0 text-xs text-stone-400">{entryCount(c)} {isClipCategory(c) ? "Clips" : "Kandidaten"}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-stone-500">Kategorien mit weniger als zwei Einträgen sind im Test mit Beispielen aufgefüllt.</p>
          <button className="btn btn-gold mt-5" onClick={onNext}>Weiter zum Voting →</button>
        </div>
      </div>
      {toast.node}
    </section>
  );
}

// ───────────────────────────────────────────── 2. Voting

function VoteStep({ run, update, onNext }: StepProps) {
  const [skipped, setSkipped] = useState(false);
  const [tie, setTie] = useState(false);
  const state = useMemo(() => testState(run, "voting"), [run]);

  if (!run.vote && !skipped) {
    return (
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-400">Stimme ab wie ein Zuschauer. Deine Auswahl zählt nur in diesem Test.</p>
          <button className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]" onClick={() => setSkipped(true)}>Überspringen →</button>
        </div>
        <Voting
          state={state}
          user={VIEWER}
          send={async ({ selections, clipSelections }) =>
            update((r) => ({ ...r, vote: { ...selections, ...clipSelections }, results: null, reveal: null }))
          }
          onVoted={() => window.scrollTo({ top: 0 })}
        />
      </section>
    );
  }

  return (
    <section className="panel mx-auto mt-10 max-w-xl p-6 text-center sm:p-8">
      <div className="relative">
        <p className="eyebrow">{run.vote ? "Teststimme gezählt" : "Ohne eigene Stimme"}</p>
        <h2 className="font-serif mt-3 text-3xl text-stone-100">Jetzt Stimmen simulieren</h2>
        <p className="mt-4 text-sm leading-relaxed text-stone-400">
          Für die Show kommen 40 erfundene Stimmen {run.vote ? "zu deiner dazu" : "ins Spiel"}. Sie sagen nichts über das echte Ergebnis aus.
        </p>
        <label className="mt-6 inline-flex cursor-pointer items-center gap-3 text-sm text-stone-200">
          <input type="checkbox" className="h-5 w-5 accent-[#d4af37]" checked={tie} onChange={(e) => setTie(e.target.checked)} />
          Gleichstand auf Platz 1 mittesten
        </label>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            className="btn btn-gold"
            onClick={() => {
              update((r) => simulateVotes(r, tie));
              onNext();
            }}
          >
            Zur Show →
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              setSkipped(false);
              update((r) => ({ ...r, vote: null, results: null, reveal: null }));
            }}
          >
            {run.vote ? "Nochmal abstimmen" : "Selbst abstimmen"}
          </button>
        </div>
      </div>
    </section>
  );
}

// ───────────────────────────────────────────── 3. Show

const noRefresh = async () => {};

function ShowStep({ run, update }: Omit<StepProps, "onNext">) {
  const send = useCallback(async (req: RevealRequest) => update((r) => applyTestReveal(r, req)), [update]);
  const data = useMemo<AdminOverviewDTO>(
    () => ({
      event: { id: "testlauf", name: "Testlauf", status: "REVEAL", startedAt: null, endedAt: null, version: run.version },
      stats: { categories: 0, nominees: 0, nominations: 0, clips: 0, openSubmissions: 0, ballots: 0, users: 0 },
      categories: run.categories,
      liveCounts: null,
      results: run.results,
      reveal: run.reveal,
    }),
    [run],
  );

  return (
    <section className="mt-8">
      {run.results ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-stone-400">Das ist die echte Reveal-Steuerung, nur mit Testdaten.</p>
            <button className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]" onClick={() => update((r) => simulateVotes(r, false))}>↺ Show von vorn</button>
          </div>
          <RevealPanel data={data} error={null} refresh={noRefresh} send={send} stageUrl="/admin/test/stage" embedded />
        </>
      ) : (
        <div className="panel mx-auto max-w-xl p-8 text-center">
          <div className="relative">
            <h2 className="font-serif text-2xl text-stone-100">Noch kein Testergebnis</h2>
            <p className="mt-3 text-sm text-stone-400">Stimme zuerst in Schritt 2 ab oder starte direkt mit erfundenen Stimmen.</p>
            <button className="btn btn-gold mt-6" onClick={() => update((r) => simulateVotes(r, false))}>Show sofort testen</button>
          </div>
        </div>
      )}
      <ObsBox />
    </section>
  );
}

function ObsBox() {
  const [url, setUrl] = useState("/reveal/test?sound=1");
  const [copied, setCopied] = useState(false);
  useEffect(() => setUrl(`${window.location.origin}/reveal/test?sound=1`), []);
  return (
    <div className="panel mt-8 p-5 sm:p-6">
      <div className="relative">
        <p className="eyebrow">OBS und Ton testen</p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-stone-400">
          Trag diese Adresse in OBS als Browserquelle ein (1920 × 1080, „Audio über OBS steuern“ an). Dort läuft eine kurze Testshow mit
          Beispielen, Soundeffekten und einem echten Clip in Dauerschleife. Nach dem Test wieder{" "}
          <strong className="text-stone-200">/reveal</strong> eintragen. Im normalen Browser einmal auf die Seite klicken, sonst bleibt der Ton gesperrt.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input className="field" readOnly value={url} aria-label="Adresse der OBS-Testbühne" onFocus={(e) => e.target.select()} />
          <button
            className="btn btn-gold shrink-0"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {}
            }}
          >
            {copied ? "✓ Kopiert" : "Kopieren"}
          </button>
          <a className="btn btn-ghost shrink-0" href={url} target="_blank">Öffnen ↗</a>
        </div>
      </div>
    </div>
  );
}
