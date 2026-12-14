import Link from "next/link";

/** Dezenter Footer mit Rechtslinks (nicht auf der OBS-Bühne und im Admin-Bereich). */
export function LegalFooter() {
  return (
    <footer className="relative z-10 pb-6 pt-2 text-center text-xs tracking-wide text-white/40">
      <Link href="/datenschutz" className="transition-colors hover:text-[#f5d76e]">
        Datenschutz
      </Link>
    </footer>
  );
}
