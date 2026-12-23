/**
 * Strähnen-Grafik für einen Look: aus Länge, Spitzen, Wellen, Pony, Fade und Bart
 * wird eine abstrakte Silhouette erzeugt. Deterministisch (Seed), also auf Server
 * und Browser gleich, ganz ohne Fotos.
 */
import type { LookArt as Art } from "@/lib/looks";

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const W = 300, H = 380;
const CX = 150, CY = 150, R = 80;
const f = (n: number) => n.toFixed(1);

const TONES: Record<NonNullable<Art["tone"]>, [string, string]> = {
  brass: ["#c4a46c", "#c4a46c"],
  honey: ["#8f7446", "#f3d79d"],
  copper: ["#8a5634", "#e0904f"],
};

interface Strand { d: string; w: number; o: number }

function strands(a: Art): Strand[] {
  const r = rng(a.seed);
  const n = a.len < 0.1 ? 64 : 46;
  const out: Strand[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const ang = ((196 + u * 148) * Math.PI) / 180; // oberer Bogen des Kopfes
    const nx = Math.cos(ang), ny = Math.sin(ang);
    const side = nx; // −1 links … 1 rechts
    const s = u < 0.5 ? -1 : 1; // Scheitel in der Mitte
    const sx = CX + R * nx, sy = CY + R * ny;
    const jitter = (k: number) => (r() - 0.5) * k;
    const w = 0.6 + r() * 1.1, o = 0.35 + r() * 0.65;
    const central = Math.abs(side) < 0.38;

    // Pony
    if (a.fringe && a.fringe !== "none" && central) {
      if (a.fringe === "short") {
        const ex = sx + s * (10 + r() * 10), ey = CY - R * 0.42 + jitter(10);
        out.push({ d: `M ${f(sx)} ${f(sy)} C ${f(sx + s * 4)} ${f(sy - 14)}, ${f(ex - s * 2)} ${f(CY - R * 0.9)}, ${f(ex)} ${f(ey)}`, w, o });
      } else {
        const ex = CX + s * (R * 0.62 + r() * 8), ey = CY + 6 + jitter(14);
        out.push({ d: `M ${f(sx)} ${f(sy)} C ${f(CX + s * 6)} ${f(CY - R * 0.55)}, ${f(CX + s * R * 0.42)} ${f(CY - R * 0.35)}, ${f(ex)} ${f(ey)}`, w, o });
      }
      continue;
    }

    // Kurz: Strähnen stehen nach außen, an den Seiten bei einem Fade fast nichts
    if (a.len < 0.35) {
      const fadeK = a.fade ? 1 - Math.min(1, Math.abs(side) * 1.25) ** 2 * 0.85 : 1;
      const l = (7 + a.len * 120) * fadeK + (a.ends === "choppy" ? jitter(10) : jitter(2));
      // weiche Schnitte liegen an, fransige stehen eher ab
      const k = a.ends === "soft" ? 0.6 : 0.15;
      let dx = nx * (1 - k) + s * 0.35 * k, dy = ny * (1 - k) + k;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const ex = sx + dx * l, ey = sy + dy * l + a.len * 20;
      out.push({ d: `M ${f(sx)} ${f(sy)} C ${f(sx + nx * l * 0.45)} ${f(sy + ny * l * 0.45)}, ${f(ex - s * 3)} ${f(ey - 6)}, ${f(ex)} ${f(ey)}`, w, o });
      continue;
    }

    // Mittel/lang: über den Kopf nach unten fallen
    const reach = Math.abs(side);
    const px = CX + s * (R + 2 + (1 - reach) * 26 + r() * 10), py = CY + 2 + r() * 14;
    let end = CY - 10 + a.len * 200;
    if (a.ends === "choppy") end += jitter(46);
    if (a.ends === "soft") end += -(1 - reach) * 26 + jitter(12);
    if (a.ends === "blunt") end += jitter(3);
    if (a.fade) end = reach > 0.7 ? CY + 6 + r() * 26 : end; // Mullet: Seiten kurz, hinten lang
    const flare = a.ends === "blunt" ? -s * 8 : s * (a.len * 22 + r() * 8);
    const ex = px + flare;
    let d = `M ${f(sx)} ${f(sy)} C ${f(sx + nx * 18)} ${f(sy + ny * 18)}, ${f(px)} ${f(py - 36)}, ${f(px)} ${f(py)}`;
    const amp = (a.wave ?? 0) * 15;
    if (amp > 0.5) {
      const segs = Math.max(2, Math.round((end - py) / 34));
      for (let k = 1; k <= segs; k++) {
        const y0 = py + ((end - py) * (k - 1)) / segs, y1 = py + ((end - py) * k) / segs;
        const x1 = px + (flare * k) / segs;
        const bend = (k % 2 ? 1 : -1) * amp * (0.7 + r() * 0.6);
        d += ` Q ${f(x1 + bend)} ${f((y0 + y1) / 2)}, ${f(x1)} ${f(y1)}`;
      }
    } else {
      d += ` C ${f(px + s * 6)} ${f(py + (end - py) * 0.45)}, ${f(ex - flare * 0.4)} ${f(end - 30)}, ${f(ex)} ${f(end)}`;
    }
    out.push({ d, w, o });
  }

  // Fade: feine, nach unten auslaufende Linien an den Seiten
  if (a.fade) {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 9; k++) {
        const y = CY - 26 + k * 7.5;
        const x = CX + s * (R + 1 - k * 0.6);
        const l = 7 - k * 0.6;
        out.push({ d: `M ${f(x)} ${f(y)} l ${f(s * l)} 2`, w: 0.9, o: Math.max(0.12, 0.85 - k * 0.09) });
      }
    }
  }

  // Bart: kurze Linien entlang des Kiefers
  if (a.beard) {
    for (let i = 0; i < 26; i++) {
      const ang = ((18 + (i / 25) * 144) * Math.PI) / 180;
      const bx = CX + R * 0.9 * Math.cos(ang), by = CY + R * 1.05 * Math.sin(ang);
      const l = 8 + Math.sin(ang) * 14 + (r() - 0.5) * 4;
      out.push({ d: `M ${f(bx)} ${f(by)} q ${f(Math.cos(ang) * 3)} ${f(l * 0.6)}, ${f(Math.cos(ang) * l * 0.25)} ${f(l)}`, w: 0.6 + r() * 0.8, o: 0.4 + r() * 0.5 });
    }
  }
  return out;
}

export function LookArt({ art, id }: { art: Art; id: string }) {
  const [c0, c1] = TONES[art.tone ?? "brass"];
  const grad = `lk-${id}`;
  return (
    <svg className="look-art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={grad} gradientUnits="userSpaceOnUse" x1="0" y1={CY - R} x2="0" y2={H - 20}>
          <stop offset="0" stopColor={c0} />
          <stop offset="1" stopColor={c1} />
        </linearGradient>
      </defs>
      <g className="look-art__body">
        <ellipse cx={CX} cy={CY + 8} rx={R * 0.88} ry={R * 1.1} />
        <path d={`M ${CX - R * 0.36} ${CY + R * 1.02} L ${CX - R * 0.38} ${CY + R * 1.5} C ${CX - R * 0.9} ${CY + R * 1.68}, ${CX - R * 1.6} ${CY + R * 1.75}, ${CX - R * 1.85} ${H}`} />
        <path d={`M ${CX + R * 0.36} ${CY + R * 1.02} L ${CX + R * 0.38} ${CY + R * 1.5} C ${CX + R * 0.9} ${CY + R * 1.68}, ${CX + R * 1.6} ${CY + R * 1.75}, ${CX + R * 1.85} ${H}`} />
      </g>
      <g className="look-art__hair" stroke={`url(#${grad})`}>
        {strands(art).map((p, i) => (
          <path key={i} d={p.d} strokeWidth={p.w.toFixed(2)} opacity={p.o.toFixed(2)} pathLength={1} style={{ animationDelay: `${i * 18}ms` }} />
        ))}
      </g>
    </svg>
  );
}
