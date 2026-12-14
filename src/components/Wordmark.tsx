/** Schriftzug "OTENG AWARD'S" mit Lorbeer-Ornament. */
export function Laurel({ className = "", flip = false, height }: { className?: string; flip?: boolean; height?: number }) {
  return (
    <svg
      viewBox="0 0 64 120"
      className={className}
      style={{ ...(flip ? { transform: "scaleX(-1)" } : {}), ...(height ? { height } : {}) }}
      aria-hidden
    >
      <defs>
        <linearGradient id="laurel-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f5d76e" />
          <stop offset="0.6" stopColor="#d4af37" />
          <stop offset="1" stopColor="#8a6d1f" />
        </linearGradient>
      </defs>
      <path d="M52 114 C 22 96, 10 64, 18 8" fill="none" stroke="url(#laurel-g)" strokeWidth="2.2" strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const t = i / 6;
        const y = 104 - t * 92;
        const x = 44 - Math.sin(t * 2.2) * 26 - t * 4;
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${-35 - t * 20})`}>
            <ellipse cx="-9" cy="0" rx="10" ry="3.6" fill="url(#laurel-g)" opacity={0.9 - t * 0.25} />
            <ellipse cx="6" cy="-6" rx="9" ry="3.2" transform="rotate(70)" fill="url(#laurel-g)" opacity={0.85 - t * 0.25} />
          </g>
        );
      })}
    </svg>
  );
}

export function Wordmark({ size = "lg", tagline }: { size?: "sm" | "md" | "lg" | "xl"; tagline?: string }) {
  const text = {
    sm: "text-lg sm:text-xl",
    md: "text-3xl sm:text-4xl",
    lg: "text-5xl sm:text-7xl",
    xl: "text-6xl sm:text-8xl lg:text-[8.5rem]",
  }[size];
  const laurel = { sm: "h-8", md: "h-14", lg: "h-20 sm:h-28", xl: "h-24 sm:h-36 lg:h-44" }[size];
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-2 sm:gap-5">
        <Laurel className={`${laurel} w-auto shrink-0`} />
        <h1 className={`wordmark gold-text text-center ${text}`}>
          OTENG
          <br />
          <span className="tracking-[0.18em]">AWARD&apos;S</span>
        </h1>
        <Laurel className={`${laurel} w-auto shrink-0`} flip />
      </div>
      {tagline && <p className="eyebrow mt-5 text-center">{tagline}</p>}
    </div>
  );
}

export function WordmarkInline({ className = "" }: { className?: string }) {
  return <span className={`wordmark gold-text text-base sm:text-lg ${className}`}>OTENG AWARD&apos;S</span>;
}
