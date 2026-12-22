import type { Metadata } from "next";
import Link from "next/link";
import { WordmarkInline } from "@/components/Wordmark";

export const metadata: Metadata = {
  title: "Datenschutzerklärung · OTENG AWARD'S",
  robots: { index: false },
};

// Angaben zum Verantwortlichen kommen aus Umgebungsvariablen, damit keine
// Privatadresse im öffentlichen Code steht. Mehrzeilige Adresse mit "|" trennen.
export const dynamic = "force-dynamic";

function Missing({ what }: { what: string }) {
  return <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-300">[{what} fehlt noch]</span>;
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display mt-10 mb-3 text-lg tracking-[0.08em] text-[#f5d76e] sm:text-xl">{children}</h2>;
}

export default function Datenschutz() {
  const name = process.env.LEGAL_NAME?.trim();
  const address = process.env.LEGAL_ADDRESS?.split("|").map((l) => l.trim()).filter(Boolean);
  const email = process.env.LEGAL_EMAIL?.trim();

  return (
    <main className="relative min-h-screen bg-[#050505] px-5 py-10 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-block opacity-90 transition-opacity hover:opacity-100">
          <WordmarkInline />
        </Link>

        <h1 className="font-display gold-text mt-8 text-3xl tracking-[0.06em] sm:text-4xl">Datenschutzerklärung</h1>
        <div className="hairline my-6" />

        <div className="space-y-4 text-[15px] leading-relaxed text-white/80 [&_a]:text-[#f5d76e] [&_a]:underline-offset-2 [&_a:hover]:underline [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-white">
          <p>
            Wir nehmen den Schutz deiner Daten ernst. Diese Seite erklärt, welche Daten bei der Nutzung der Voting-Seite
            „Oteng Award&apos;s“ verarbeitet werden, wozu und auf welcher Rechtsgrundlage. Wir verarbeiten nur so wenig
            Daten wie möglich: kein Tracking, keine Analyse-Tools, keine Werbung.
          </p>

          <H2>1. Verantwortlicher</H2>
          <p>
            Verantwortlich im Sinne der Datenschutz-Grundverordnung (DSGVO) und des österreichischen
            Datenschutzgesetzes (DSG) ist:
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
              <>
                <Missing what="Anschrift" />
                <br />
              </>
            )}
            E-Mail: {email ? <a href={`mailto:${email}`}>{email}</a> : <Missing what="E-Mail-Adresse" />}
          </p>

          <H2>2. Hosting und Server-Logs</H2>
          <p>
            Die Webseite wird bei <strong>Vercel Inc.</strong>, 440 N Barranca Ave #4133, Covina, CA 91723, USA,
            gehostet. Die Server stehen in Frankfurt am Main. Beim Aufruf der Seite verarbeitet Vercel technisch
            notwendige Daten, insbesondere deine IP-Adresse, Datum und Uhrzeit, die aufgerufene Adresse sowie
            Browser- und Geräteinformationen. Das ist erforderlich, um die Seite auszuliefern und vor Angriffen zu
            schützen.
          </p>
          <p>
            Zusätzlich wird deine IP-Adresse kurzzeitig im Arbeitsspeicher des Servers verarbeitet, um zu häufige
            Anfragen zu begrenzen (Schutz vor Missbrauch und automatisierten Angriffen). Sie wird dabei nicht dauerhaft
            gespeichert.
          </p>
          <p>
            Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und stabilen Betrieb (Art. 6 Abs. 1
            lit. f DSGVO). Mit Vercel besteht ein Vertrag zur Auftragsverarbeitung (Art. 28 DSGVO). Mehr dazu:{" "}
            <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">
              Datenschutzerklärung von Vercel
            </a>
            .
          </p>

          <H2>3. Datenbank</H2>
          <p>
            Die Daten der Seite (siehe Abschnitte 4 bis 7) werden in einer Datenbank des Anbieters{" "}
            <strong>Neon, Inc.</strong> (USA) gespeichert, die in Frankfurt am Main betrieben wird. Neon verarbeitet die
            Daten ausschließlich in unserem Auftrag (Art. 28 DSGVO). Mehr dazu:{" "}
            <a href="https://neon.com/privacy-policy" target="_blank" rel="noopener noreferrer">
              Datenschutzerklärung von Neon
            </a>
            .
          </p>

          <H2>4. Anmeldung mit Twitch</H2>
          <p>
            Zum Abstimmen und für Einsendungen meldest du dich über deinen Twitch-Account an. Anbieter ist{" "}
            <strong>Twitch Interactive, Inc.</strong>, 350 Bush Street, 2nd Floor, San Francisco, CA 94104, USA. Die
            Anmeldung findet direkt bei Twitch statt. Wir erhalten <strong>nie dein Passwort</strong> und auch nicht
            deine E-Mail-Adresse, sondern nur:
          </p>
          <ul>
            <li>deine Twitch-Nutzer-ID,</li>
            <li>deinen Twitch-Benutzernamen und Anzeigenamen,</li>
            <li>die Adresse deines Twitch-Profilbilds.</li>
          </ul>
          <p>
            Der Zugangsschlüssel, den Twitch beim Login ausstellt, wird sofort nach dem Abruf dieser Angaben bei Twitch
            widerrufen und nicht gespeichert. Die Daten nutzen wir, um dich anzumelden, deinen Namen und dein
            Profilbild anzuzeigen und sicherzustellen, dass jeder Twitch-Account höchstens alle 24 Stunden abstimmen kann. Dafür speichern wir
            zu deiner Twitch-ID den Zeitpunkt deiner letzten Abstimmung.
            Rechtsgrundlage ist die Durchführung des Votings, an dem du teilnehmen möchtest (Art. 6 Abs. 1 lit. b
            DSGVO).
          </p>
          <p>
            Für die Verarbeitung bei Twitch selbst gilt die{" "}
            <a href="https://www.twitch.tv/p/legal/privacy-notice/" target="_blank" rel="noopener noreferrer">
              Datenschutzerklärung von Twitch
            </a>
            .
          </p>

          <H2>5. Abstimmung</H2>
          <p>
            Wenn du deine Stimmen abgibst, speichern wir zusammen mit deiner Twitch-Nutzer-ID, welchen Kandidaten du in
            welcher Kategorie gewählt hast (bzw. welchen Clip), und den Zeitpunkt. Das ist nötig, um die Stimmen zu zählen und
            Mehrfachabstimmungen zu verhindern. Öffentlich gezeigt werden ausschließlich die Gesamtergebnisse (Anzahl
            der Stimmen pro Kandidat), niemals, wer wie abgestimmt hat. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.
          </p>

          <H2>6. Einsendungen</H2>
          <p>
            Vor dem Votingstart kannst du Kategorien, Kandidaten und Twitch-Clips vorschlagen. Wir speichern dann deinen
            Vorschlag samt deiner Begründung oder Beschreibung, deine Twitch-Nutzer-ID, deinen Namen, den Zeitpunkt und
            ob der Vorschlag angenommen wurde. Deinen Namen als Einsender sieht nur die Verwaltung der Seite, er wird
            nicht öffentlich gezeigt. Rechtsgrundlage ist die Bearbeitung deines Vorschlags (Art. 6 Abs. 1 lit. b DSGVO).
          </p>

          <H2>7. Nominierte und Clips</H2>
          <p>
            Für die Nominierungen zeigen wir öffentliche Twitch-Profildaten der nominierten Personen an (Twitch-Nutzer-ID,
            Benutzername, Profilbild). Diese werden über die offizielle Twitch-Schnittstelle abgerufen und bei der
            Preisverleihung zusammen mit den erhaltenen Stimmen gezeigt. Rechtsgrundlage ist unser berechtigtes
            Interesse an der Durchführung der Community-Preisverleihung (Art. 6 Abs. 1 lit. f DSGVO). Wer nicht
            nominiert sein möchte, kann uns jederzeit kontaktieren. Wir entfernen die Nominierung dann.
          </p>
          <p>
            Zu nominierten Clips speichern wir die öffentlichen Angaben von Twitch: Link, Titel, Vorschaubild, Dauer,
            den Kanal und den Namen der Person, die den Clip erstellt hat. Auch hier gilt: Wer in einem Clip vorkommt
            oder ihn erstellt hat und das nicht möchte, kann sich jederzeit bei uns melden.
          </p>

          <H2>8. Bilder und Clips von Twitch-Servern</H2>
          <p>
            Profilbilder und Vorschaubilder von Clips werden direkt von den Servern von Twitch geladen. Dabei wird deine
            IP-Adresse an Twitch übermittelt. Das ist technisch notwendig, um die Bilder anzuzeigen (Art. 6 Abs. 1
            lit. f DSGVO).
          </p>
          <p>
            Clips werden mit dem offiziellen Player von Twitch (clips.twitch.tv) abgespielt. Er wird{" "}
            <strong>erst geladen, wenn du auf „Abspielen“ klickst</strong>. Dann erhält Twitch deine IP-Adresse sowie
            Geräte- und Browserdaten und kann eigene Cookies setzen und die Nutzung auswerten. Auf der Präsentationsseite
            der Preisverleihung startet die Regie den Player, dort wird er ohne deinen Klick geladen.
          </p>

          <H2>9. Cookies und lokaler Speicher</H2>
          <p>Wir setzen ausschließlich technisch notwendige Cookies:</p>
          <ul>
            <li>
              <strong>oa_session</strong>: hält dich nach dem Twitch-Login angemeldet (14 Tage oder bis zur Abmeldung).
            </li>
            <li>
              <strong>oa_oauth_state</strong>: schützt den Login-Vorgang vor Manipulation (10 Minuten).
            </li>
            <li>
              <strong>oa_next</strong>: bringt dich nach dem Login zurück zum Einsende-Formular (10 Minuten).
            </li>
            <li>
              <strong>oa_admin</strong>: nur für die Verwaltung der Seite (12 Stunden).
            </li>
          </ul>
          <p>
            Außerdem merkt sich dein Browser (lokaler Speicher) deine Auswahl, bis du sie endgültig absendest, damit sie
            beim Neuladen nicht verloren geht. Nach dem Absenden wird dieser Eintrag gelöscht.
          </p>
          <p>
            Diese Speicherungen sind für den von dir gewünschten Dienst unbedingt erforderlich und bedürfen daher keiner
            Einwilligung (§ 165 Abs. 3 TKG 2021). Die Schriftarten werden von unserem eigenen Server geladen, es
            findet keine Verbindung zu Google statt.
          </p>

          <H2>10. Übermittlung in die USA</H2>
          <p>
            Vercel, Neon und Twitch sind Unternehmen mit Sitz in den USA. Soweit dabei Daten in die USA übermittelt
            werden, geschieht dies auf Grundlage des EU-US Data Privacy Framework (Angemessenheitsbeschluss, Art. 45
            DSGVO) bzw. der EU-Standardvertragsklauseln (Art. 46 DSGVO).
          </p>

          <H2>11. Speicherdauer</H2>
          <p>
            Anmelde-Sitzungen enden automatisch nach Ablauf der oben genannten Zeiten. Deine Profilangaben und
            abgegebenen Stimmen und Einsendungen speichern wir, solange sie für die Durchführung der Preisverleihung und die
            Nachvollziehbarkeit ihrer Ergebnisse erforderlich sind. Auf Anfrage löschen wir deine Daten jederzeit,
            soweit dem keine gesetzliche Pflicht zur Aufbewahrung entgegensteht.
          </p>

          <H2>12. Deine Rechte</H2>
          <p>Du hast jederzeit das Recht auf:</p>
          <ul>
            <li>Auskunft über deine gespeicherten Daten (Art. 15 DSGVO),</li>
            <li>Berichtigung (Art. 16 DSGVO) und Löschung (Art. 17 DSGVO),</li>
            <li>Einschränkung der Verarbeitung (Art. 18 DSGVO),</li>
            <li>Datenübertragbarkeit (Art. 20 DSGVO),</li>
            <li>
              Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21 DSGVO),
            </li>
            <li>
              Beschwerde bei einer Datenschutz-Aufsichtsbehörde (Art. 77 DSGVO), in Österreich bei der{" "}
              <a href="https://www.dsb.gv.at" target="_blank" rel="noopener noreferrer">
                Österreichischen Datenschutzbehörde
              </a>
              , Barichgasse 40–42, 1030 Wien.
            </li>
          </ul>
          <p>Wende dich dafür einfach an die oben genannte Kontaktadresse.</p>

          <H2>13. Freiwilligkeit</H2>
          <p>
            Die Teilnahme am Voting und an den Einsendungen ist freiwillig. Ohne Anmeldung mit Twitch ist eine Abstimmung jedoch nicht möglich,
            da sonst Mehrfachabstimmungen nicht verhindert werden könnten. Eine automatisierte Entscheidungsfindung oder
            Profilbildung findet nicht statt.
          </p>

          <p className="pt-8 text-sm text-white/40">Stand: Dezember 2026</p>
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
