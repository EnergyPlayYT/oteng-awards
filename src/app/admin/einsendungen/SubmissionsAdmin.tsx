"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Backdrop } from "@/components/Backdrop";
import { WordmarkInline } from "@/components/Wordmark";
import { api, ApiError, Avatar, ErrorNote, Spinner } from "@/components/ui";
import { ClipPlayerModal, ClipThumb } from "@/components/clips";
import { isClipCategory } from "@/lib/results";
import type { CategoryType, ClipInfo, ConfigCategory } from "@/lib/types";
import type { SubmissionDTO, SubmissionStatus, SubmissionType } from "@/lib/submission-types";
import { StatusPill, useAdminOverview, useToast } from "../shared";

const TYPES: { value: SubmissionType | "ALL"; label: string }[] = [
  { value: "ALL", label: "Alle" },
  { value: "CATEGORY", label: "Kategorien" },
  { value: "CANDIDATE", label: "Kandidaten" },
  { value: "CLIP", label: "Clips" },
];
const STATUSES: { value: SubmissionStatus | "ALL"; label: string }[] = [
  { value: "NEW", label: "Neu" },
  { value: "ACCEPTED", label: "Angenommen" },
  { value: "REJECTED", label: "Abgelehnt" },
  { value: "ALL", label: "Alle" },
];
const STATUS_STYLE: Record<SubmissionStatus, { label: string; cls: string }> = {
  NEW: { label: "Neu", cls: "text-sky-300" },
  ACCEPTED: { label: "Angenommen", cls: "text-emerald-300" },
  REJECTED: { label: "Abgelehnt", cls: "text-red-300" },
};
const TYPE_LABEL: Record<SubmissionType, string> = { CATEGORY: "Kategorie", CANDIDATE: "Kandidat", CLIP: "Clip" };

type AcceptOptions = { categoryId?: string; categoryType?: CategoryType };

export default function SubmissionsAdmin() {
  const router = useRouter();
  const { data, error: overviewError, refresh } = useAdminOverview(4000);
  const toast = useToast();
  const [items, setItems] = useState<SubmissionDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<SubmissionType | "ALL">("ALL");
  const [status, setStatus] = useState<SubmissionStatus | "ALL">("NEW");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [playing, setPlaying] = useState<ClipInfo | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await api<{ submissions: SubmissionDTO[] }>("/api/admin/submissions")).submissions);
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.replace("/admin/login");
      else setError(e instanceof Error ? e.message : "Fehler beim Laden.");
    }
  }, [router]);

  useEffect(() => {
    void load();
    const t = setInterval(() => !document.hidden && void load(), 5000);
    return () => clearInterval(t);
  }, [load]);

  const process = async (s: SubmissionDTO, body: { action: "accept" | "reject" } & AcceptOptions) => {
    if (busyId) return;
    setBusyId(s.id);
    try {
      const r = await api<{ already?: boolean; categoryName?: string }>(`/api/admin/submissions/${s.id}`, { method: "POST", json: body });
      if (body.action === "reject") toast.ok(`„${s.title}“ abgelehnt.`);
      else if (s.type === "CATEGORY") toast.ok(`Kategorie „${s.title}“ angelegt.`);
      else
        toast.ok(
          r.already
            ? `„${s.title}“ war bereits in „${r.categoryName}“. Einsendung als angenommen markiert.`
            : `„${s.title}“ wurde in „${r.categoryName}“ übernommen.`,
        );
    } catch (e) {
      toast.err(e);
    } finally {
      await Promise.all([load(), refresh()]);
      setBusyId(null);
    }
  };

  const count = useMemo(() => {
    const list = items ?? [];
    return {
      type: (t: SubmissionType | "ALL") => list.filter((s) => (status === "ALL" || s.status === status) && (t === "ALL" || s.type === t)).length,
      status: (st: SubmissionStatus | "ALL") => list.filter((s) => (type === "ALL" || s.type === type) && (st === "ALL" || s.status === st)).length,
    };
  }, [items, type, status]);

  if (!data || !items) {
    return (
      <>
        <Backdrop density={0.4} />
        <main className="relative z-10 grid min-h-dvh place-items-center text-[var(--color-gold)]">
          {error || overviewError ? <ErrorNote>{error || overviewError}</ErrorNote> : <Spinner />}
        </main>
      </>
    );
  }

  const locked = data.event.status !== "SETUP";
  const clipCategories = data.categories.filter(isClipCategory);
  const shown = items.filter((s) => (type === "ALL" || s.type === type) && (status === "ALL" || s.status === status));

  return (
    <>
      <Backdrop density={0.35} intensity={0.7} />
      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <WordmarkInline />
            <span className="eyebrow hidden sm:inline">Einsendungen</span>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill status={data.event.status} />
            <a href="/admin" className="btn btn-ghost !min-h-10 !px-4 !text-[0.68rem]">← Dashboard</a>
          </div>
        </header>

        <section className="mt-10">
          <h1 className="font-display gold-text text-3xl tracking-wide sm:text-5xl">EINSENDUNGEN</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-stone-400">
            {locked
              ? "Das Voting wurde gestartet. Neue Einsendungen und Übernahmen sind nicht mehr möglich, alles bleibt hier nachvollziehbar."
              : "Vorschläge der Zuschauer. Nichts davon landet automatisch im Voting: Du entscheidest bei jeder Einsendung selbst."}
          </p>
        </section>

        <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <Filter label="Typ" options={TYPES} value={type} onChange={setType} count={count.type} />
          <Filter label="Status" options={STATUSES} value={status} onChange={setStatus} count={count.status} />
        </div>
        {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}

        <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
          {shown.length === 0 && (
            <div className="panel p-10 text-center text-stone-400 lg:col-span-2">
              {items.length === 0 ? "Noch keine Einsendungen." : "Keine Einsendungen mit diesem Filter."}
            </div>
          )}
          {shown.map((s) => (
            <SubmissionCard
              key={`${s.id}:${s.status}`}
              s={s}
              locked={locked}
              busy={busyId === s.id}
              disabled={busyId !== null}
              clipCategories={clipCategories}
              onPlay={setPlaying}
              onAccept={(opts) => process(s, { action: "accept", ...opts })}
              onReject={() => process(s, { action: "reject" })}
            />
          ))}
        </div>
      </main>
      <ClipPlayerModal clip={playing} onClose={() => setPlaying(null)} />
      {toast.node}
    </>
  );
}

function Filter<T extends string>({
  label,
  options,
  value,
  onChange,
  count,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  count: (v: T) => number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Filter: ${label}`}>
      <span className="label !mb-0 mr-1">{label}</span>
      {options.map((o) => (
        <button
          key={o.value}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-10 rounded-full border px-4 text-xs font-semibold tracking-wide transition ${
            value === o.value
              ? "border-[var(--color-gold)] bg-[rgba(212,175,55,0.14)] text-[var(--color-gold-light)]"
              : "border-white/10 text-stone-400 hover:border-[var(--hairline)] hover:text-stone-200"
          }`}
        >
          {o.label} <span className="ml-1 tabular-nums opacity-60">{count(o.value)}</span>
        </button>
      ))}
    </div>
  );
}

const fmt = (iso: string) => new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });

function SubmissionCard({
  s,
  locked,
  busy,
  disabled,
  clipCategories,
  onPlay,
  onAccept,
  onReject,
}: {
  s: SubmissionDTO;
  locked: boolean;
  busy: boolean;
  disabled: boolean;
  clipCategories: ConfigCategory[];
  onPlay: (c: ClipInfo) => void;
  onAccept: (opts: AcceptOptions) => void;
  onReject: () => void;
}) {
  const [categoryType, setCategoryType] = useState<CategoryType>("CANDIDATE");
  const [picked, setPicked] = useState("");
  // Bei genau einer Clip-Kategorie ist sie vorausgewählt → wirklich ein Klick
  const target = clipCategories.some((c) => c.id === picked) ? picked : clipCategories.length === 1 ? clipCategories[0].id : "";
  const st = STATUS_STYLE[s.status];
  const gone = s.type === "CANDIDATE" && !s.categoryId;
  const blocked = (s.type === "CLIP" && !target) || gone;

  return (
    <article className="panel p-5">
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.65rem] font-bold tracking-[0.22em] text-[var(--color-gold)] uppercase">{TYPE_LABEL[s.type]}</span>
          <span className={`pill !px-2.5 !py-1 !text-[0.58rem] ${st.cls}`}>{st.label}</span>
        </div>

        {s.type === "CATEGORY" && (
          <div className="mt-3">
            <h2 className="font-display gold-text text-xl break-words tracking-wide">
              {s.title}
              {s.abbreviation && <span className="ml-3 align-middle font-sans text-xs font-bold tracking-[0.2em] text-stone-400">{s.abbreviation}</span>}
            </h2>
            {s.description && <p className="mt-2 text-sm leading-relaxed break-words text-stone-300">{s.description}</p>}
            {s.reason && (
              <p className="mt-3 border-l-2 border-[var(--hairline)] pl-3 text-sm leading-relaxed break-words text-stone-400">
                <span className="text-stone-500">Begründung:</span> {s.reason}
              </p>
            )}
          </div>
        )}

        {s.type === "CANDIDATE" && s.candidate && (
          <div className="mt-3 flex items-center gap-4">
            <Avatar src={s.candidate.avatarUrl} alt="" size={64} />
            <div className="min-w-0 flex-1">
              <a href={`https://www.twitch.tv/${s.candidate.login}`} target="_blank" rel="noopener noreferrer" className="block truncate text-lg font-semibold text-stone-100 hover:text-[var(--color-gold-light)]">
                {s.candidate.displayName}
              </a>
              <p className="truncate text-sm text-stone-400">für {s.categoryName}{gone && " (gelöscht)"}</p>
            </div>
            <div className="text-right">
              <div className="font-display gold-text text-2xl tabular-nums">{s.proposals}×</div>
              <div className="text-[0.6rem] tracking-[0.15em] text-stone-500 uppercase">vorgeschlagen</div>
            </div>
          </div>
        )}

        {s.type === "CLIP" && s.clip && (
          <div className="mt-3 grid gap-4 sm:grid-cols-[220px_1fr]">
            <ClipThumb clip={s.clip} onPlay={() => onPlay(s.clip!)} />
            <div className="min-w-0">
              <p className="font-semibold break-words text-stone-100">{s.clip.title}</p>
              <p className="mt-1 text-sm text-stone-400">
                Clip von <span className="text-[var(--color-gold-light)]">{s.clip.creatorName}</span> · Kanal {s.clip.broadcasterName}
              </p>
              <a href={s.clip.url} target="_blank" rel="noopener noreferrer" className="mt-2 block truncate text-xs text-stone-500 underline decoration-white/20 underline-offset-4 hover:text-[var(--color-gold-light)]">
                {s.clipUrl}
              </a>
              {s.status === "ACCEPTED" && s.categoryName && <p className="mt-2 text-xs text-emerald-300/80">Übernommen in {s.categoryName}</p>}
            </div>
          </div>
        )}

        <p className="mt-4 text-xs leading-relaxed text-stone-500">
          Eingereicht von{" "}
          {s.submitters.slice(0, 6).map((u, i) => (
            <span key={u.login}>
              {i > 0 && ", "}
              <span className="text-stone-300" title={fmt(u.createdAt)}>{u.displayName}</span>
            </span>
          ))}
          {s.submitters.length > 6 && ` und ${s.submitters.length - 6} weiteren`} · {fmt(s.createdAt)}
          {s.processedAt && <> · bearbeitet {fmt(s.processedAt)}</>}
        </p>

        {s.status === "NEW" && (
          <div className="mt-4 border-t border-white/5 pt-4">
            {!locked && s.type === "CATEGORY" && (
              <div className="mb-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Art der Kategorie">
                <span className="text-xs text-stone-500">Anlegen als</span>
                {(["CANDIDATE", "CLIP"] as const).map((t) => (
                  <button
                    key={t}
                    role="radio"
                    aria-checked={categoryType === t}
                    onClick={() => setCategoryType(t)}
                    className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition ${
                      categoryType === t ? "border-[var(--color-gold)] text-[var(--color-gold-light)]" : "border-white/10 text-stone-500 hover:text-stone-300"
                    }`}
                  >
                    {t === "CLIP" ? "▶ Clip-Kategorie" : "♛ Kandidaten-Kategorie"}
                  </button>
                ))}
              </div>
            )}
            {!locked && s.type === "CLIP" &&
              (clipCategories.length === 0 ? (
                <p className="mb-3 text-xs text-amber-200/80">Lege zuerst im Dashboard eine Clip-Kategorie an, um Clips zu übernehmen.</p>
              ) : (
                <select className="field mb-3 !min-h-11 !py-2 !text-sm" value={target} onChange={(e) => setPicked(e.target.value)} aria-label="Clip-Kategorie">
                  <option value="" disabled>Clip-Kategorie wählen …</option>
                  {clipCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              ))}
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                className="btn btn-gold !min-h-11 !px-5 !text-[0.7rem]"
                disabled={locked || disabled || blocked}
                onClick={() => onAccept(s.type === "CATEGORY" ? { categoryType } : s.type === "CLIP" ? { categoryId: target } : {})}
              >
                {busy && <Spinner />} Ins Voting übernehmen
              </button>
              <button className="btn btn-danger !min-h-11 !px-5 !text-[0.7rem]" disabled={disabled} onClick={onReject}>
                Ablehnen
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
