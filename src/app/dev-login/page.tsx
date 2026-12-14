import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { Backdrop } from "@/components/Backdrop";
import { WordmarkInline } from "@/components/Wordmark";

export const dynamic = "force-dynamic";

/** Nur im lokalen Entwicklungsmodus (TWITCH_MOCK=true) – simuliert den Twitch-Login. */
export default function DevLogin() {
  if (!env.twitchMock) notFound();
  return (
    <>
      <Backdrop />
      <main className="relative z-10 flex min-h-dvh items-center justify-center px-5">
        <form action="/api/auth/twitch/login" method="get" className="panel w-full max-w-md p-8 text-center">
          <WordmarkInline />
          <p className="eyebrow mt-6">Entwicklungsmodus</p>
          <h1 className="font-serif mt-3 text-3xl text-stone-100">Simulierter Twitch-Login</h1>
          <p className="mt-3 text-sm text-stone-400">
            TWITCH_MOCK ist aktiv. Gib einen beliebigen Testnamen ein. In Produktion ist diese Seite deaktiviert.
          </p>
          <input name="mock" required maxLength={25} pattern="[A-Za-z0-9_]+" placeholder="z. B. Mustafa123" className="field mt-6" autoFocus />
          <button className="btn btn-twitch mt-6 w-full">Als Testnutzer anmelden</button>
        </form>
      </main>
    </>
  );
}
