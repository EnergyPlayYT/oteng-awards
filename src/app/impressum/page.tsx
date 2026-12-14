import type { Metadata } from "next";
import Link from "next/link";
import { WordmarkInline } from "@/components/Wordmark";

export const metadata: Metadata = {
  title: "Impressum · OTENG AWARD'S",
  robots: { index: false },
};

// Angaben kommen aus Umgebungsvariablen (keine Privatadresse im öffentlichen Code).
// LEGAL_ADDRESS: Zeilen mit "|" trennen. LEGAL_PHONE ist optional.
export const dynamic = "force-dynamic";

function Missing({ what }: { what: string }) {
  return <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-300">[{what} fehlt noch]</span>;
}

export default function Impressum() {
  const name = process.env.LEGAL_NAME?.trim();
  const address = process.env.LEGAL_ADDRESS?.split("|").map((l) => l.trim()).filter(Boolean);
  const email = process.env.LEGAL_EMAIL?.trim();
  const phone = process.env.LEGAL_PHONE?.trim();

  return (
    <main className="relative min-h-screen bg-[#050505] px-5 py-10 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-block opacity-90 transition-opacity hover:opacity-100">
          <WordmarkInline />
        </Link>

        <h1 className="font-display gold-text mt-8 text-3xl tracking-[0.06em] sm:text-4xl">Impressum</h1>
        <div className="hairline my-6" />

        <div className="space-y-6 text-[15px] leading-relaxed text-white/80 [&_a]:text-[#f5d76e] [&_a]:underline-offset-2 [&_a:hover]:underline [&_strong]:text-white">
          <section>
            <h2 className="font-display mb-2 text-lg tracking-[0.08em] text-[#f5d76e]">Offenlegung gemäß § 25 MedienG und § 5 ECG</h2>
            <p>
              Medieninhaber und Betreiber:
              <br />
              <strong>{name || <Missing what="Name" />}</strong>
              <br />
              {address?.length ? (
                address.map((line) => (
                  <span key={line}>
                    {line}
                    <br />
                  </span>
                ))
              ) : (
                <Missing what="Anschrift" />
              )}
            </p>
          </section>

          <section>
            <h2 className="font-display mb-2 text-lg tracking-[0.08em] text-[#f5d76e]">Kontakt</h2>
            <p>
              E-Mail: {email ? <a href={`mailto:${email}`}>{email}</a> : <Missing what="E-Mail-Adresse" />}
              {phone && (
                <>
                  <br />
                  Telefon: <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>
                </>
              )}
            </p>
          </section>

          <section>
            <h2 className="font-display mb-2 text-lg tracking-[0.08em] text-[#f5d76e]">Über diese Seite</h2>
            <p>
              Die Oteng Award&apos;s sind eine Community-Preisverleihung des Twitch-Kanals{" "}
              <a href="https://www.twitch.tv/oteng77" target="_blank" rel="noopener noreferrer">
                oteng77
              </a>
              . Grundlegende Richtung: Information über die Preisverleihung und Durchführung des
              Community-Votings. Die Seite steht in keiner Verbindung zu Twitch Interactive, Inc.
            </p>
          </section>

          <p className="text-sm text-white/50">
            Hinweise zum Datenschutz findest du in der <Link href="/datenschutz">Datenschutzerklärung</Link>.
          </p>
        </div>

        <div className="mt-10">
          <Link href="/" className="btn btn-ghost">
            Zurück zur Startseite
          </Link>
        </div>
      </div>
    </main>
  );
}
