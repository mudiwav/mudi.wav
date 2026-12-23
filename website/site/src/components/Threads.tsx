/**
 * „Fäden“: erzeugte Linien-Grafik statt Fotos. Wird auf dem Server gerendert
 * (deterministisch über einen Seed), braucht also kein JavaScript im Browser.
 */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

interface Props {
  count?: number;
  seed?: number;
  spread?: number;
  fit?: "slice" | "none";
  className?: string;
}

export function Threads({ count = 20, seed = 7, spread = 1, fit = "slice", className }: Props) {
  const W = 600, H = 800;
  const r = rng(seed);
  const paths = Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1) - 0.5;
    const x0 = W * 0.5 + k * 40 + (r() - 0.5) * 10;
    const x3 = W * 0.5 + k * W * 1.25 * spread + (r() - 0.5) * 40;
    const c1x = x0 + 220 + (r() - 0.5) * 80;
    const c2x = x3 - 260 * (0.6 + r() * 0.6);
    return {
      d: `M ${x0.toFixed(1)} -20 C ${c1x.toFixed(1)} ${(H * 0.28).toFixed(1)}, ${c2x.toFixed(1)} ${(H * 0.62).toFixed(1)}, ${x3.toFixed(1)} ${H + 20}`,
      w: (0.5 + r() * 0.9) * 1.1,
      o: 0.25 + r() * 0.75,
      delay: i * 55 + 250,
    };
  });
  return (
    <svg
      className={`threads ${className ?? ""}`}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={fit === "none" ? "none" : "xMidYMid slice"}
      aria-hidden="true"
      focusable="false"
    >
      <g>
        {paths.map((p, i) => (
          <path key={i} d={p.d} pathLength={1} strokeWidth={p.w.toFixed(2)} opacity={p.o.toFixed(2)} style={{ animationDelay: `${p.delay}ms` }} />
        ))}
      </g>
    </svg>
  );
}
