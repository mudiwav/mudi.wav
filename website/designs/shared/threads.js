/*
 * „Fäden“: generative Linien-Grafik statt Fotos (keine fremden Bilder nötig).
 * Nutzung: <svg data-threads data-count="22" data-seed="3" data-spread="1"></svg>
 * Farbe kommt über CSS (stroke: currentColor).
 */
(function () {
  "use strict";
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  function draw(svg) {
    const W = 600, H = 800;
    const count = +svg.dataset.count || 20;
    const spread = +svg.dataset.spread || 1;
    const r = rng(+svg.dataset.seed || 7);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", svg.dataset.fit || "xMidYMid slice");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const ns = "http://www.w3.org/2000/svg";
    const g = document.createElementNS(ns, "g");
    g.setAttribute("class", "threads__g");
    for (let i = 0; i < count; i++) {
      const k = i / (count - 1) - 0.5; // -0.5 … 0.5
      // Alle Fäden starten gebündelt oben und fächern nach unten wie Haarsträhnen auf
      const x0 = W * 0.5 + k * 40 + (r() - 0.5) * 10;
      const x3 = W * 0.5 + k * W * 1.25 * spread + (r() - 0.5) * 40;
      const c1x = x0 + 220 + (r() - 0.5) * 80;
      const c2x = x3 - 260 * (0.6 + r() * 0.6);
      const d = `M ${x0.toFixed(1)} -20 C ${c1x.toFixed(1)} ${(H * 0.28).toFixed(1)}, ${c2x.toFixed(1)} ${(H * 0.62).toFixed(1)}, ${x3.toFixed(1)} ${H + 20}`;
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      p.setAttribute("pathLength", "1");
      p.style.setProperty("--i", i);
      p.style.setProperty("--w", (0.5 + r() * 0.9).toFixed(2));
      p.style.setProperty("--o", (0.25 + r() * 0.75).toFixed(2));
      g.appendChild(p);
    }
    svg.appendChild(g);
    svg.classList.add("threads");
  }
  document.querySelectorAll("svg[data-threads]").forEach(draw);
})();
