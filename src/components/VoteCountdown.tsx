"use client";
import { useEffect, useRef, useState } from "react";
import { formatCountdown, VOTE_COOLDOWN_MS } from "@/lib/cooldown";

/**
 * Goldener Countdown bis zum nächsten Vote. Reine Anzeige: die Restzeit kommt vom
 * Server und wird mit einer monotonen Uhr heruntergezählt, sodass eine verstellte
 * Geräteuhr nichts ändert. Bei 00:00:00 fragt onExpire den Server erneut.
 */
export function VoteCountdown({ remainingMs, onExpire }: { remainingMs: number; onExpire: () => void }) {
  const end = useRef(0);
  const fired = useRef(false);
  const [left, setLeft] = useState(remainingMs);

  useEffect(() => {
    end.current = performance.now() + remainingMs;
    fired.current = false;
    setLeft(remainingMs);
    const tick = () => {
      const ms = Math.max(0, end.current - performance.now());
      setLeft(ms);
      if (ms <= 0 && !fired.current) {
        fired.current = true;
        onExpire();
      }
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [remainingMs, onExpire]);

  const [h, m, s] = formatCountdown(left).split(":");
  // Balken schrumpft von voll (24 Stunden) bis leer
  const progress = Math.min(1, Math.max(0, left / VOTE_COOLDOWN_MS));

  return (
    <div className="countdown" role="timer" aria-live="off" aria-label={`Nächster Vote in ${h} Stunden, ${m} Minuten, ${s} Sekunden`}>
      <p className="eyebrow">Nächster Vote in</p>
      <div className="countdown-digits" aria-hidden="true">
        <Unit value={h} label="Std" />
        <span className="countdown-colon">:</span>
        <Unit value={m} label="Min" />
        <span className="countdown-colon">:</span>
        <Unit value={s} label="Sek" />
      </div>
      <div className="countdown-bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
      <p className="mt-4 text-sm text-stone-400">Du kannst alle 24 Stunden erneut abstimmen.</p>
    </div>
  );
}

function Unit({ value, label }: { value: string; label: string }) {
  return (
    <span className="countdown-unit">
      <span key={value} className="countdown-value gold-text">
        {value}
      </span>
      <span className="countdown-label">{label}</span>
    </span>
  );
}
