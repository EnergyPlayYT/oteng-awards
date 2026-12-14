"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Backdrop } from "@/components/Backdrop";
import { Wordmark } from "@/components/Wordmark";
import { api, ErrorNote, Spinner } from "@/components/ui";

export default function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/login", { method: "POST", json: { username, password } });
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anmeldung fehlgeschlagen.");
      setBusy(false);
    }
  };

  return (
    <>
      <Backdrop density={0.6} />
      <main className="relative z-10 flex min-h-dvh items-center justify-center px-5 py-12">
        <div className="w-full max-w-md">
          <div className="animate-fade-up">
            <Wordmark size="md" />
          </div>
          <form onSubmit={submit} className="panel animate-fade-up delay-2 mt-10 p-7 sm:p-9">
            <p className="eyebrow text-center">Admin Panel</p>
            <h1 className="font-serif mt-2 text-center text-3xl text-stone-100">Anmeldung</h1>
            <div className="mt-8 space-y-5">
              <div>
                <label className="label" htmlFor="u">Benutzername</label>
                <input id="u" className="field" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>
              <div>
                <label className="label" htmlFor="p">Passwort</label>
                <input id="p" type="password" className="field" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <ErrorNote>{error}</ErrorNote>
              <button className="btn btn-gold w-full" disabled={busy}>
                {busy && <Spinner />} Anmelden
              </button>
            </div>
          </form>
        </div>
      </main>
    </>
  );
}
