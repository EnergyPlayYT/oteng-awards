"use client";
import { useEffect, useRef } from "react";

/**
 * Luxuriöser Hintergrund: warmer Lichtkegel, langsam rotierende Lichtstrahlen,
 * aufsteigender Goldstaub (Canvas) und gelegentliche Reflexion.
 * Performance: wenige Partikel, pausiert in Hintergrund-Tabs, respektiert reduced-motion.
 */
export function Backdrop({ density = 1, intensity = 1 }: { density?: number; intensity?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0,
      h = 0,
      dpr = 1,
      raf = 0;
    type P = { x: number; y: number; r: number; vy: number; vx: number; a: number; tw: number; ph: number };
    let parts: P[] = [];

    const make = (randomY: boolean): P => ({
      x: Math.random() * w,
      y: randomY ? Math.random() * h : h + 10,
      r: Math.random() * 1.6 + 0.35,
      vy: -(Math.random() * 0.25 + 0.06),
      vx: (Math.random() - 0.5) * 0.08,
      a: Math.random() * 0.55 + 0.15,
      tw: Math.random() * 0.02 + 0.005,
      ph: Math.random() * Math.PI * 2,
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(90, (w * h) / 16000) * density);
      parts = Array.from({ length: count }, () => make(true));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y += p.vy;
        p.x += p.vx;
        p.ph += p.tw;
        if (p.y < -10) Object.assign(p, make(false));
        const alpha = p.a * (0.55 + 0.45 * Math.sin(p.ph)) * intensity;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `rgba(255, 236, 170, ${alpha})`);
        g.addColorStop(0.35, `rgba(212, 175, 55, ${alpha * 0.5})`);
        g.addColorStop(1, "rgba(212, 175, 55, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };

    resize();
    if (reduced) draw();
    else loop();

    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) loop();
    };
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [density, intensity]);

  return (
    <div className="backdrop" aria-hidden>
      <div className="rays" />
      <div className="sheen" />
      <canvas ref={ref} />
      <div className="vignette" />
    </div>
  );
}
