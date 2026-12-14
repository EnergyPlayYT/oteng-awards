"use client";
import { useEffect, useMemo, useRef } from "react";

/**
 * Optionale, synthetisierte Soundeffekte (keine Audiodateien nötig).
 * Aktiv nur mit ?sound=1 in der URL – z. B. für die OBS-Browserquelle
 * (dort "Audio über OBS steuern" aktivieren).
 */
export function useStageSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  const enabled = useRef(false);

  useEffect(() => {
    enabled.current = new URLSearchParams(window.location.search).get("sound") === "1";
  }, []);

  return useMemo(() => {
    const ctx = () => {
      if (!enabled.current) return null;
      if (!ctxRef.current) {
        try {
          ctxRef.current = new AudioContext();
        } catch {
          return null;
        }
      }
      void ctxRef.current.resume().catch(() => {});
      return ctxRef.current;
    };

    const tone = (ac: AudioContext, freq: number, start: number, dur: number, gain = 0.08, type: OscillatorType = "sine") => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, ac.currentTime + start);
      g.gain.linearRampToValueAtTime(gain, ac.currentTime + start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + start);
      o.stop(ac.currentTime + start + dur + 0.05);
    };

    const whoosh = (ac: AudioContext, start: number, dur: number, gain = 0.12) => {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(400, ac.currentTime + start);
      f.frequency.exponentialRampToValueAtTime(3000, ac.currentTime + start + dur);
      const g = ac.createGain();
      g.gain.value = gain;
      src.connect(f).connect(g).connect(ac.destination);
      src.start(ac.currentTime + start);
    };

    return {
      reveal() {
        const ac = ctx();
        if (!ac) return;
        whoosh(ac, 0, 1.2);
        [523.25, 659.25, 783.99].forEach((f, i) => tone(ac, f, 1.25 + i * 0.04, 1.8, 0.05));
      },
      winner() {
        const ac = ctx();
        if (!ac) return;
        // Spannungsaufbau
        for (let i = 0; i < 18; i++) tone(ac, 110 + i * 6, i * 0.22, 0.25, 0.03 + i * 0.002, "triangle");
        whoosh(ac, 3.6, 1.0, 0.18);
        // Fanfare
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, f, 4.5 + i * 0.06, 3.2, 0.06));
      },
    };
  }, []);
}
