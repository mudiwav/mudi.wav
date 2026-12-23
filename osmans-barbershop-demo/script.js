/* =========================================================
   Osman's Barbershop – Konzeptentwurf
   Effekte: Klingen-Loader, Lampen-Spotlight, Klick-Funken,
   Scroll-Animationen, Galerie mit Lightbox, Preis-Umschalter,
   Termin-Anfrage in 4 Schritten.
   ========================================================= */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const hasGsap = typeof window.gsap !== "undefined";
  document.documentElement.classList.add("js");

  /* ---------------- Öffnungszeiten (Zeit in Krefeld) ---------------- */
  const HOURS = { 1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 16], 0: null };
  const DAYNAMES = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  const SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  function berlinNow() {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const get = t => parts.find(p => p.type === t).value;
    const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[get("weekday")];
    return { day: wd, mins: (+get("hour") % 24) * 60 + +get("minute") };
  }
  function statusText() {
    const { day, mins } = berlinNow();
    const h = HOURS[day];
    if (h && mins >= h[0] * 60 && mins < h[1] * 60) return { open: true, text: `Jetzt geöffnet · bis ${h[1]} Uhr` };
    // nächste Öffnung suchen
    for (let i = 0; i < 8; i++) {
      const d = (day + i) % 7, hh = HOURS[d];
      if (!hh) continue;
      if (i === 0 && mins < hh[0] * 60) return { open: false, text: `Geschlossen · öffnet ${hh[0]} Uhr` };
      if (i === 1) return { open: false, text: `Geschlossen · morgen ab ${hh[0]} Uhr` };
      if (i > 1) return { open: false, text: `Geschlossen · ${SHORT[d]} ab ${hh[0]} Uhr` };
    }
    return { open: false, text: "Geschlossen" };
  }
  function renderStatus() {
    const s = statusText();
    $$("[data-status]").forEach(el => { el.classList.toggle("is-open", s.open); $("b", el).textContent = s.text; });
  }
  function renderHours() {
    const list = $("[data-hours]"); if (!list) return;
    const today = berlinNow().day;
    list.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => {
      const h = HOURS[d];
      return `<li class="${d === today ? "is-today" : ""} ${h ? "" : "is-closed"}"><span>${DAYNAMES[d]}${d === today ? '<span class="today">Heute</span>' : ""}</span><span>${h ? `${String(h[0]).padStart(2, "0")}:00 – ${h[1]}:00` : "geschlossen"}</span></li>`;
    }).join("");
  }
  renderStatus(); renderHours(); setInterval(renderStatus, 60000);
  $$("[data-year]").forEach(e => (e.textContent = new Date().getFullYear()));

  /* ---------------- Toast ---------------- */
  const toastEl = $(".toast"); let toastT;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("is-on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("is-on"), 2200); }

  /* ---------------- Klick-Effekt: Klinge + Funken ---------------- */
  const cvs = $(".fx"), ctx = cvs.getContext("2d");
  let parts = [], slashes = [], raf = null;
  const DPR = Math.min(devicePixelRatio || 1, 2);
  function sizeCanvas() { cvs.width = innerWidth * DPR; cvs.height = innerHeight * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
  sizeCanvas(); addEventListener("resize", sizeCanvas);
  function burst(x, y, big = false) {
    if (reduce) return;
    const ang = -0.45 + (Math.random() - .5) * .3;
    slashes.push({ x, y, ang, len: big ? 160 : 90, life: 1 });
    const n = big ? 46 : 18;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (big ? 3 : 1.6) + Math.random() * (big ? 6 : 4);
      const hair = Math.random() < .35;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (hair ? 1 : 2), life: 1, decay: .012 + Math.random() * .02, hair, rot: Math.random() * 6, vr: (Math.random() - .5) * .3, len: 6 + Math.random() * 10, r: 1 + Math.random() * 1.8 });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    slashes = slashes.filter(s => (s.life -= .06) > 0);
    slashes.forEach(s => {
      const p = 1 - s.life, half = s.len * Math.min(1, p * 3) / 2;
      const dx = Math.cos(s.ang) * half, dy = Math.sin(s.ang) * half;
      const g = ctx.createLinearGradient(s.x - dx, s.y - dy, s.x + dx, s.y + dy);
      g.addColorStop(0, "rgba(232,205,142,0)"); g.addColorStop(.5, `rgba(255,246,220,${s.life})`); g.addColorStop(1, "rgba(232,205,142,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 2.2 * s.life + .4; ctx.shadowColor = "#c9a35c"; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(s.x - dx, s.y - dy); ctx.lineTo(s.x + dx, s.y + dy); ctx.stroke();
    });
    ctx.shadowBlur = 0;
    parts = parts.filter(p => (p.life -= p.decay) > 0);
    parts.forEach(p => {
      p.vx *= .97; p.vy = p.vy * .97 + (p.hair ? .06 : .18); p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.hair) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.strokeStyle = `rgba(60,42,28,${p.life})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-p.len / 2, 0); ctx.quadraticCurveTo(0, -3, p.len / 2, 0); ctx.stroke(); ctx.restore();
        ctx.strokeStyle = `rgba(201,163,92,${p.life * .6})`; ctx.lineWidth = .6;
      } else {
        ctx.fillStyle = `rgba(${232},${190 + Math.random() * 40 | 0},${120},${p.life})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life + .3, 0, Math.PI * 2); ctx.fill();
      }
    });
    if (parts.length || slashes.length) raf = requestAnimationFrame(tick); else { raf = null; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  addEventListener("pointerdown", e => {
    if (e.target.closest("input, textarea, .lightbox__fig")) return;
    burst(e.clientX, e.clientY, !!e.target.closest("[data-book], .btn--gold, .cta__big"));
  });

  /* ---------------- Ripple auf Buttons ---------------- */
  $$(".btn").forEach(b => b.addEventListener("pointerdown", e => {
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height);
    const el = document.createElement("span"); el.className = "ripple";
    el.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(el); setTimeout(() => el.remove(), 800);
  }));

  /* ---------------- Spotlight-Rahmen ---------------- */
  $$(".spotlight").forEach(el => el.addEventListener("pointermove", e => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`);
  }));

  /* ---------------- Kopieren der Telefonnummer ---------------- */
  function scramble(el) {
    if (reduce) return;
    const final = el.dataset.final || (el.dataset.final = el.textContent);
    let f = 0;
    const iv = setInterval(() => {
      el.textContent = final.split("").map((c, i) => (/\d/.test(c) && i > f / 1.5 ? Math.floor(Math.random() * 10) : c)).join("");
      if (++f > final.length * 1.5 + 4) { clearInterval(iv); el.textContent = final; }
    }, 28);
  }
  $$("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    const num = b.dataset.copy;
    try { await navigator.clipboard.writeText(num); toast(`${num} kopiert`); }
    catch { toast(`Nummer: ${num}`); }
    const s = $("[data-scramble]", b); if (s) scramble(s);
  }));

  /* ---------------- Preise ---------------- */
  const PRICES = {
    krefeld: [
      ["Haarschnitt trocken / nass", 21, "haar"], ["Waschen – Schneiden – Föhnen", 24, "haar"],
      ["Haarschnitt normal mit Maschine", 13, "haar"], ["Haarschnitt Modell mit Maschine", 17, "haar"],
      ["Kinderhaarschnitt bis 12 Jahre", 17, "haar"], ["Skin Fade mit Messer", 21, "haar"],
      ["Bart-Glatt-Rasur", 13, "bart"], ["Vollbart formen", 19, "bart"], ["Bartrasur mit Maschine", 8, "bart"],
      ["Augenbrauenzupfen mit Faden", 8, "pflege"], ["Ohren-/Nasenhaarentfernung mit Wachs", 6, "pflege"],
      ["Kopfmassage", 8, "pflege"], ["Dampfbehandlung", 6, "pflege"],
      ["Osman's Special Paket", 50, "pflege", "special"]
    ],
    willich: [
      ["Haarschnitt trocken", 19, "haar"], ["Haarschnitt mit Maschine", 13, "haar"], ["Waschen und Föhnen", 8, "haar"],
      ["Kinderhaarschnitt bis 10 Jahre", 14, "haar"], ["Haarschnitt mit Augenbrauenzupfen", 24, "haar"],
      ["Skin Fade (0 mm)", 19, "haar"], ["Skin Fade mit Messer", 21, "haar"], ["Kopfrasur mit Rasiermesser", 19, "haar"],
      ["Bartrasur", 13, "bart", "ab"], ["Bartrasur Modell", 17, "bart"], ["Vollbart formen", 19, "bart"], ["Konturen sauber", 8, "bart"],
      ["Augenbrauenzupfen mit Faden", 8, "pflege"], ["Ohren-/Nasenhaarentfernung mit Wachs", 6, "pflege"], ["Kopfmassage", 8, "pflege"]
    ]
  };
  let shop = "krefeld", cat = "all";
  const plist = $("[data-plist]");
  function renderPrices(animate = true) {
    const rows = PRICES[shop].filter(r => cat === "all" || r[2] === cat || (r[3] === "special" && cat === "pflege"));
    plist.innerHTML = rows.map(([name, price, , flag]) => `
      <li class="pi ${flag === "special" ? "pi--special" : ""}">
        <span class="pi__name">${name}${flag === "special" ? '<span class="pi__tag">nur Krefeld</span>' : ""}</span>
        <span class="pi__dots"></span>
        <span class="pi__price">${flag === "ab" ? "<small>ab</small>" : ""}<span class="n" data-v="${price}">${price}</span> €</span>
      </li>`).join("");
    if (!hasGsap || !animate || reduce) return;
    const items = $$(".pi", plist);
    gsap.fromTo(items, { opacity: 0, y: 24, clipPath: "inset(0 0 100% 0)" }, { opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)", duration: .7, stagger: .035, ease: "expo.out" });
    $$(".n", plist).forEach((n, i) => {
      const o = { v: 0 };
      gsap.to(o, { v: +n.dataset.v, duration: 1, delay: i * .035, ease: "power3.out", onUpdate: () => (n.textContent = Math.round(o.v)) });
    });
  }
  renderPrices(false);

  function pillTo(group, btn) {
    const pill = $(".filter__pill", group); if (!pill) return;
    pill.style.width = btn.offsetWidth + "px"; pill.style.transform = `translateX(${btn.offsetLeft}px)`;
  }
  function setupFilter(group, onPick) {
    const btns = $$("button", group);
    const sync = () => pillTo(group, btns.find(b => b.classList.contains("is-active")));
    btns.forEach(b => b.addEventListener("click", () => { btns.forEach(x => x.classList.toggle("is-active", x === b)); sync(); onPick(b); }));
    sync(); addEventListener("resize", sync); document.fonts && document.fonts.ready.then(sync);
  }
  setupFilter($(".filter--shop"), b => { shop = b.dataset.shop; renderPrices(); });
  $$("[data-cats] .cat").forEach(b => b.addEventListener("click", () => {
    $$("[data-cats] .cat").forEach(x => x.classList.toggle("is-active", x === b)); cat = b.dataset.cat; renderPrices();
  }));

  /* ---------------- Galerie: Filter + Lightbox ---------------- */
  const gal = $("[data-gallery]");
  setupFilter($(".gallery .filter"), b => {
    const f = b.dataset.filter, items = $$(".gi", gal);
    const state = hasGsap && window.Flip ? Flip.getState(items) : null;
    items.forEach(it => it.classList.toggle("is-hidden", f !== "all" && it.dataset.shop !== f));
    if (state) Flip.from(state, { duration: .8, ease: "expo.inOut", scale: true, absolute: true, onEnter: els => gsap.fromTo(els, { opacity: 0, scale: .85 }, { opacity: 1, scale: 1, duration: .7 }), onLeave: els => gsap.to(els, { opacity: 0, scale: .85, duration: .5 }) });
  });

  const lb = $(".lightbox"), lbImg = $(".lightbox__fig img"), lbCap = $(".lightbox__fig figcaption"), lbCount = $(".lightbox__count");
  let lbItems = [], lbIdx = 0;
  function lbShow(i, from) {
    lbIdx = (i + lbItems.length) % lbItems.length;
    const fig = lbItems[lbIdx], img = $("img", fig);
    lbImg.src = img.src; lbImg.alt = img.alt;
    lbCap.innerHTML = fig.querySelector("figcaption").innerHTML;
    lbCount.textContent = `${String(lbIdx + 1).padStart(2, "0")} / ${String(lbItems.length).padStart(2, "0")}`;
    if (!hasGsap || reduce) return;
    const run = () => {
      if (from) {
        const a = from.getBoundingClientRect(), b = lbImg.getBoundingClientRect();
        gsap.fromTo(lbImg, { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: a.width / b.width, opacity: .6 }, { x: 0, y: 0, scale: 1, opacity: 1, duration: .8, ease: "expo.out" });
      } else gsap.fromTo(lbImg, { opacity: 0, scale: .94 }, { opacity: 1, scale: 1, duration: .5, ease: "power3.out" });
    };
    lbImg.complete ? run() : (lbImg.onload = () => { lbImg.onload = null; run(); });
  }
  function lbOpen(fig) {
    lbItems = $$(".gi:not(.is-hidden)", gal);
    lb.classList.add("is-open"); lb.setAttribute("aria-hidden", "false"); lenis && lenis.stop();
    if (hasGsap) gsap.to(".lightbox__bg", { opacity: 1, duration: .5 });
    lbShow(lbItems.indexOf(fig), $("img", fig));
  }
  function lbClose() {
    if (!lb.classList.contains("is-open")) return;
    const done = () => { lb.classList.remove("is-open"); lb.setAttribute("aria-hidden", "true"); lenis && lenis.start(); };
    if (hasGsap) { gsap.to(lbImg, { opacity: 0, scale: .92, duration: .35 }); gsap.to(".lightbox__bg", { opacity: 0, duration: .4, onComplete: done }); } else done();
  }
  $$(".gi", gal).forEach(fig => {
    fig.addEventListener("click", () => lbOpen(fig));
    if (fine && hasGsap) {
      fig.addEventListener("pointermove", e => { const r = fig.getBoundingClientRect(); gsap.to(fig, { rotateY: ((e.clientX - r.left) / r.width - .5) * 6, rotateX: -((e.clientY - r.top) / r.height - .5) * 6, transformPerspective: 900, duration: .6 }); });
      fig.addEventListener("pointerleave", () => gsap.to(fig, { rotateX: 0, rotateY: 0, duration: .8, ease: "expo.out" }));
    }
  });
  $$("[data-lb-close]").forEach(b => b.addEventListener("click", lbClose));
  $("[data-lb-prev]").addEventListener("click", () => lbShow(lbIdx - 1));
  $("[data-lb-next]").addEventListener("click", () => lbShow(lbIdx + 1));
  let sx = null;
  lb.addEventListener("touchstart", e => (sx = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", e => { if (sx == null) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 50) lbShow(lbIdx + (d < 0 ? 1 : -1)); sx = null; });

  /* ---------------- Termin-Anfrage ---------------- */
  const book = $(".book"), panel = $(".book__panel");
  const sel = { shop: null, services: [], day: null, time: null };
  let step = 1;
  const PHONES = { Krefeld: ["02151 935 59 79", "+4921519355979"], Willich: ["02154 894 06 40", "+4921548940640"] };

  // Gesetzliche Feiertage NRW (dann geschlossen)
  function holidays(y) {
    const a = y % 19, bb = Math.floor(y / 100), c = y % 100, d = Math.floor(bb / 4), e = bb % 4, f = Math.floor((bb + 8) / 25), g = Math.floor((bb - f + 1) / 3),
      h = (19 * a + bb - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mon = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    const easter = new Date(y, mon - 1, day), off = n => { const x = new Date(easter); x.setDate(x.getDate() + n); return `${x.getMonth() + 1}-${x.getDate()}`; };
    return new Set(["1-1", "5-1", "10-3", "11-1", "12-25", "12-26", off(-2), off(1), off(39), off(50), off(60)]);
  }
  function buildDays() {
    const box = $("[data-days]"); box.innerHTML = "";
    const base = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(base); d.setDate(base.getDate() + i);
      const wd = d.getDay(), b = document.createElement("button");
      const hol = holidays(d.getFullYear()).has(`${d.getMonth() + 1}-${d.getDate()}`);
      b.className = "day"; b.type = "button"; b.disabled = wd === 0 || hol;
      if (hol) b.title = "Feiertag – geschlossen";
      b.innerHTML = `<small>${i === 0 ? "Heute" : i === 1 ? "Morgen" : SHORT[wd]}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString("de-DE", { month: "short" })}</small>`;
      b.dataset.label = `${DAYNAMES[wd]}, ${d.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}`; b.dataset.wd = wd;
      b.addEventListener("click", () => {
        $$(".day", box).forEach(x => x.classList.toggle("is-on", x === b)); sel.day = b.dataset.label;
        const sat = wd === 6, late = $("[data-not-sat]");
        late.disabled = sat; if (sat && late.classList.contains("is-on")) { late.classList.remove("is-on"); sel.time = null; }
      });
      box.appendChild(b);
    }
  }
  $$(".pick__opt").forEach(o => o.addEventListener("click", () => {
    $$(".pick__opt").forEach(x => x.classList.toggle("is-on", x === o));
    sel.shop = $("b", o).textContent;
    const sp = $("[data-krefeld-only]"); sp.disabled = sel.shop !== "Krefeld";
    if (sp.disabled && sp.classList.contains("is-on")) { sp.classList.remove("is-on"); sel.services = sel.services.filter(s => s !== sp.textContent); }
    setTimeout(() => go(2), 380);
  }));
  $$('[data-chips="service"] .chip').forEach(c => c.addEventListener("click", () => {
    c.classList.toggle("is-on");
    sel.services = $$('[data-chips="service"] .chip.is-on').map(x => x.textContent);
  }));
  $$('[data-chips="time"] .chip').forEach(c => c.addEventListener("click", () => {
    $$('[data-chips="time"] .chip').forEach(x => x.classList.toggle("is-on", x === c && !x.classList.contains("is-on")));
    sel.time = c.classList.contains("is-on") ? c.textContent : null;
  }));

  function nudge(el) { if (hasGsap) gsap.fromTo(el, { x: -8 }, { x: 0, duration: .5, ease: "elastic.out(1, .3)" }); }
  function valid(s) {
    if (s === 1 && !sel.shop) { toast("Bitte wähle einen Shop"); nudge($(".pick")); return false; }
    if (s === 2 && !sel.services.length) { toast("Wähle mindestens eine Leistung"); nudge($('[data-chips="service"]')); return false; }
    if (s === 3 && !sel.day) { toast("Wähle deinen Wunschtag"); nudge($("[data-days]")); return false; }
    if (s === 4) {
      let ok = true;
      [["[data-name]", v => v.trim().length > 1], ["[data-tel]", v => v.replace(/\D/g, "").length >= 6]].forEach(([q, t]) => {
        const inp = $(q), f = inp.closest(".field"); f.classList.remove("is-error"); void f.offsetWidth;
        if (!t(inp.value)) { f.classList.add("is-error"); ok = false; }
      });
      if (!ok) toast("Bitte Name und Handynummer angeben");
      return ok;
    }
    return true;
  }
  function go(n) {
    const cur = $(`.book__step[data-step="${step}"]`), next = $(`.book__step[data-step="${n}"]`);
    const dir = n > step ? 1 : -1;
    step = n;
    book.className = `book is-open step-${n}`;
    $("[data-stepno]").textContent = Math.min(n, 4);
    $(".book__progress span").style.width = `${Math.min(n, 4) * 25}%`;
    if (n === 5) {
      $("[data-summary]").textContent =
        `Shop: ${sel.shop}\nLeistung: ${sel.services.join(", ")}\nWunschtermin: ${sel.day}${sel.time ? `, ${sel.time}` : ""}\nName: ${$("[data-name]").value.trim()}\nHandy: ${$("[data-tel]").value.trim()}`;
      const ph = PHONES[sel.shop]; const call = $("[data-call]"); call.href = `tel:${ph[1]}`; call.textContent = `Lieber anrufen: ${ph[0]}`;
      const r = panel.getBoundingClientRect(); setTimeout(() => burst(r.left + r.width / 2, r.top + 120, true), 350);
    }
    if (!hasGsap || reduce) { cur.classList.remove("is-active"); next.classList.add("is-active"); return; }
    gsap.to(cur, { x: -40 * dir, opacity: 0, duration: .25, ease: "power2.in", onComplete: () => {
      cur.classList.remove("is-active"); gsap.set(cur, { clearProps: "all" });
      next.classList.add("is-active");
      gsap.fromTo(next, { x: 40 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: .5, ease: "expo.out" });
      gsap.fromTo($$(".chip, .day, .pick__opt, .field", next), { y: 14, opacity: 0 }, { y: 0, opacity: (i, el) => (el.disabled ? .22 : 1), stagger: .025, duration: .5, ease: "power3.out", clearProps: "transform" });
    } });
  }
  $("[data-next]").addEventListener("click", () => { if (valid(step)) go(step + 1); });
  $("[data-prev]").addEventListener("click", () => step > 1 && go(step - 1));

  function openBook() {
    Object.assign(sel, { shop: null, services: [], day: null, time: null });
    $$(".book .is-on").forEach(x => x.classList.remove("is-on"));
    $$(".book input").forEach(i => (i.value = ""));
    $$(".book__step").forEach(s => s.classList.toggle("is-active", s.dataset.step === "1"));
    $$(".book .chip").forEach(c => (c.disabled = false));
    step = 1; buildDays();
    book.className = "book is-open step-1"; book.setAttribute("aria-hidden", "false");
    $("[data-stepno]").textContent = 1; $(".book__progress span").style.width = "25%";
    lenis && lenis.stop();
    if (hasGsap && !reduce) {
      gsap.to(".book__bg", { opacity: 1, duration: .4 });
      gsap.fromTo(panel, { y: 60, opacity: 0, scale: .96, clipPath: "inset(10% 10% 10% 10% round 10px)" }, { y: 0, opacity: 1, scale: 1, clipPath: "inset(0% 0% 0% 0% round 10px)", duration: .8, ease: "expo.out" });
      gsap.fromTo(".book__step.is-active .pick__opt", { y: 30, opacity: 0 }, { y: 0, opacity: 1, stagger: .08, duration: .7, delay: .2, ease: "expo.out" });
    } else $(".book__bg").style.opacity = 1;
  }
  function closeBook() {
    if (!book.classList.contains("is-open")) return;
    const done = () => { book.className = "book"; book.setAttribute("aria-hidden", "true"); lenis && lenis.start(); };
    if (hasGsap && !reduce) { gsap.to(panel, { y: 40, opacity: 0, duration: .35, ease: "power2.in" }); gsap.to(".book__bg", { opacity: 0, duration: .4, onComplete: done }); } else done();
  }
  $$("[data-book]").forEach(b => b.addEventListener("click", () => { closeMenu(); setTimeout(openBook, 40); }));
  $$("[data-close]").forEach(b => b.addEventListener("click", closeBook));
  addEventListener("keydown", e => {
    if (e.key === "Escape") { closeBook(); lbClose(); closeMenu(); }
    if (lb.classList.contains("is-open")) { if (e.key === "ArrowRight") lbShow(lbIdx + 1); if (e.key === "ArrowLeft") lbShow(lbIdx - 1); }
  });

  /* ---------------- Menü ---------------- */
  const burger = $(".burger");
  function closeMenu() { document.body.classList.remove("menu-open"); burger.setAttribute("aria-expanded", "false"); $(".menu").setAttribute("aria-hidden", "true"); }
  burger.addEventListener("click", () => {
    const open = document.body.classList.toggle("menu-open");
    burger.setAttribute("aria-expanded", open); $(".menu").setAttribute("aria-hidden", !open);
    open ? lenis && lenis.stop() : lenis && lenis.start();
  });
  $$(".menu a").forEach(a => a.addEventListener("click", () => { closeMenu(); lenis && lenis.start(); }));

  /* ---------------- Ab hier: GSAP-Animationen ---------------- */
  let lenis = null;
  if (!hasGsap) { $(".loader").classList.add("is-done"); document.body.classList.remove("is-loading"); $$(".js .reveal").forEach(e => e.classList.remove("reveal")); return; }
  gsap.registerPlugin(...[ScrollTrigger, SplitText, window.Flip].filter(Boolean));

  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: .1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  }
  // Anker-Links weich scrollen
  $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    const id = a.getAttribute("href"); if (id.length < 2 && id !== "#top") return;
    const t = id === "#top" ? 0 : $(id); if (t === null) return;
    e.preventDefault(); lenis ? lenis.scrollTo(t, { offset: id === "#top" ? 0 : -60, duration: 1.6 }) : (t === 0 ? scrollTo({ top: 0, behavior: "smooth" }) : t.scrollIntoView({ behavior: "smooth" }));
  }));

  /* Cursor */
  if (fine && !reduce) {
    document.body.classList.add("has-cursor");
    const cur = $(".cursor"), dot = $(".cursor__dot"), ring = $(".cursor__ring"), label = $(".cursor__label");
    const dx = gsap.quickTo(dot, "x", { duration: .1 }), dy = gsap.quickTo(dot, "y", { duration: .1 });
    const rx = gsap.quickTo(ring, "x", { duration: .45, ease: "power3" }), ry = gsap.quickTo(ring, "y", { duration: .45, ease: "power3" });
    addEventListener("pointermove", e => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); });
    document.addEventListener("pointerover", e => {
      const t = e.target.closest("[data-cursor], a, button");
      cur.classList.toggle("is-hover", !!t);
      label.textContent = t ? (t.dataset.cursor || "") : "";
    });
    addEventListener("pointerdown", () => gsap.fromTo(ring, { scale: .7 }, { scale: 1, duration: .6, ease: "elastic.out(1,.4)" }));
    document.addEventListener("mouseleave", () => gsap.to([dot, ring], { opacity: 0 }));
    document.addEventListener("mouseenter", () => gsap.to([dot, ring], { opacity: 1 }));
  }

  /* Magnetische Buttons */
  if (fine && !reduce) $$(".magnetic").forEach(m => {
    const xT = gsap.quickTo(m, "x", { duration: .5, ease: "power3" }), yT = gsap.quickTo(m, "y", { duration: .5, ease: "power3" });
    m.addEventListener("pointermove", e => { const r = m.getBoundingClientRect(); xT((e.clientX - r.left - r.width / 2) * .3); yT((e.clientY - r.top - r.height / 2) * .4); });
    m.addEventListener("pointerleave", () => { xT(0); yT(0); });
  });

  /* 3D-Kippen der Shop-Karten */
  if (fine && !reduce) $$("[data-tilt]").forEach(c => {
    c.addEventListener("pointermove", e => { const r = c.getBoundingClientRect(); gsap.to(c, { rotateY: ((e.clientX - r.left) / r.width - .5) * 8, rotateX: -((e.clientY - r.top) / r.height - .5) * 8, duration: .6, ease: "power2.out" }); });
    c.addEventListener("pointerleave", () => gsap.to(c, { rotateX: 0, rotateY: 0, duration: 1, ease: "elastic.out(1,.5)" }));
  });

  /* Nav-Links: Text rollt beim Hover */
  $$(".nav__links a").forEach(a => { const t = a.textContent; a.innerHTML = `<span>${t}</span><span aria-hidden="true">${t}</span>`; });

  /* Lampen-Spotlight im Hero */
  const hero = $(".hero");
  if (fine) {
    hero.addEventListener("pointermove", e => { const r = hero.getBoundingClientRect(); hero.style.setProperty("--sx", `${e.clientX - r.left}px`); hero.style.setProperty("--sy", `${e.clientY - r.top}px`); });
  } else if (!reduce) {
    const o = { x: 30, y: 30 };
    gsap.to(o, { x: 75, y: 45, duration: 5, repeat: -1, yoyo: true, ease: "sine.inOut", onUpdate: () => { hero.style.setProperty("--sx", `${o.x}%`); hero.style.setProperty("--sy", `${o.y}%`); } });
  }

  /* Reveal-Ziele markieren */
  $$(".ritual, .shop, .hours, .insta, .reviews, .shops__walkin, .prices__bar").forEach(e => e.classList.add("reveal"));

  /* ---------------- Loader → Intro ---------------- */
  const intro = gsap.timeline({ paused: true });
  intro
    .from(".hero__img", { scale: 1.35, duration: 2.2, ease: "expo.out" }, 0)
    .from(".hero__title .t", { yPercent: 110, rotate: 3, duration: 1.3, stagger: .12, ease: "expo.out" }, .1)
    .from(".hero__kicker", { y: 20, opacity: 0, duration: .9, ease: "expo.out" }, .35)
    .from(".hero__lead, .hero__cta > *", { y: 30, opacity: 0, duration: 1, stagger: .08, ease: "expo.out" }, .5)
    .from(".hero__facts > div", { y: 30, opacity: 0, duration: 1, stagger: .08, ease: "expo.out" }, .7)
    .from(".nav", { yPercent: -100, opacity: 0, duration: 1, ease: "expo.out", clearProps: "transform,opacity" }, .4)
    .from(".scroll-cue", { scale: 0, rotate: -90, duration: 1.2, ease: "expo.out" }, .9);
  const yr = $('.hero__facts [data-count="2008"]');
  intro.add(() => { const o = { v: 1990 }; gsap.to(o, { v: 2008, duration: 1.6, ease: "power3.out", onUpdate: () => (yr.textContent = Math.round(o.v)) }); }, .7);

  function finishLoader() {
    $(".loader").classList.add("is-done"); document.body.classList.remove("is-loading");
    ScrollTrigger.refresh();
  }
  if (reduce) { finishLoader(); }
  else {
    const cnt = $(".loader__count b"), c = { v: 0 };
    const tl = gsap.timeline({ onComplete: finishLoader });
    tl.from(".loader__word span", { yPercent: 110, duration: .9, stagger: .05, ease: "expo.out" })
      .from(".loader__since", { opacity: 0, y: 10, duration: .6 }, .2)
      .to(".loader__bar i", { scaleX: 1, duration: 1.3, ease: "power2.inOut" }, .2)
      .to(c, { v: 100, duration: 1.3, ease: "power2.inOut", onUpdate: () => (cnt.textContent = Math.round(c.v)) }, .2)
      .to(".loader__center", { opacity: 0, scale: .96, duration: .35, ease: "power2.in" }, 1.6)
      .to(".loader__slash", { scaleX: 1, duration: .45, ease: "expo.inOut" }, 1.75)
      .to(".loader__half--top", { yPercent: -105, rotate: -2, duration: 1.1, ease: "expo.inOut" }, 2.15)
      .to(".loader__half--bottom", { yPercent: 105, rotate: -2, duration: 1.1, ease: "expo.inOut" }, 2.15)
      .to(".loader__slash", { opacity: 0, duration: .3 }, 2.25)
      .add(() => intro.play(), 2.25);
  }
  if (reduce) intro.progress(1);

  /* Hero-Parallax beim Scrollen */
  gsap.to(".hero__media", { yPercent: 18, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });
  gsap.to(".hero__content", { yPercent: -12, opacity: .2, ease: "none", scrollTrigger: { trigger: hero, start: "40% top", end: "bottom top", scrub: true } });

  /* Nav: Hintergrund + ausblenden beim Runterscrollen */
  const nav = $(".nav");
  ScrollTrigger.create({ start: 0, end: "max", onUpdate: self => {
    nav.classList.toggle("is-scrolled", self.scroll() > 40);
    nav.classList.toggle("is-hidden", self.direction === 1 && self.scroll() > 600 && !document.body.classList.contains("menu-open"));
  } });
  gsap.to(".progress span", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: .3 } });
  $$(".nav__links a").forEach(a => {
    const sec = $(a.getAttribute("href")); if (!sec) return;
    ScrollTrigger.create({ trigger: sec, start: "top 50%", end: "bottom 50%", onToggle: s => a.classList.toggle("is-active", s.isActive) });
  });

  /* Marquee: läuft endlos, reagiert auf Scroll-Tempo und -Richtung */
  const track = $(".marquee__track");
  track.innerHTML += track.innerHTML;
  const mq = gsap.to(track, { xPercent: -50, duration: 26, ease: "none", repeat: -1 });
  let mqDir = 1;
  ScrollTrigger.create({ start: 0, end: "max", onUpdate: s => {
    const v = s.getVelocity(); if (Math.abs(v) < 5) return;
    mqDir = v > 0 ? 1 : -1;
    gsap.to(mq, { timeScale: mqDir * Math.min(5, 1 + Math.abs(v) / 400), duration: .2, overwrite: true });
    gsap.to(mq, { timeScale: mqDir, duration: 1.2, delay: .25, ease: "power2.out" });
  } });
  gsap.to(".marquee__track i", { rotate: 360, repeat: -1, duration: 6, ease: "none" });

  /* Statement: Wort für Wort aufleuchten */
  const st = $("[data-words]");
  if (st) {
    const split = SplitText.create(st, { type: "words", wordsClass: "w" });
    gsap.to(split.words, { opacity: 1, stagger: .1, ease: "none", scrollTrigger: { trigger: st, start: "top 80%", end: "bottom 45%", scrub: true } });
  }

  /* Überschriften: Buchstaben fallen rein */
  $$(".h2").forEach(h => {
    const s = SplitText.create(h, { type: "lines,words", mask: "lines" });
    gsap.from(s.words, { yPercent: 115, duration: 1.1, stagger: .06, ease: "expo.out", scrollTrigger: { trigger: h, start: "top 85%" } });
  });
  $$(".kicker").forEach(k => gsap.from(k, { opacity: 0, x: -20, duration: .9, ease: "expo.out", scrollTrigger: { trigger: k, start: "top 90%" } }));

  /* Karten etc. einblenden */
  ScrollTrigger.batch(".reveal", {
    start: "top 88%",
    onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, stagger: .09, ease: "expo.out", overwrite: true })
  });
  // Galerie-Bilder: Vorhang öffnet sich
  $$(".gi").forEach(g => gsap.fromTo(g, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: 1.3, ease: "expo.inOut", scrollTrigger: { trigger: g, start: "top 90%" } }));

  /* Zähler */
  $$(".ritual [data-count]").forEach(n => {
    const o = { v: 0 }, end = +n.dataset.count;
    ScrollTrigger.create({ trigger: n, start: "top 90%", once: true, onEnter: () => gsap.to(o, { v: end, duration: 1.6, ease: "power3.out", onUpdate: () => (n.textContent = Math.round(o.v)) }) });
  });

  /* Parallax-Bilder */
  $$("[data-speed]").forEach(img => gsap.fromTo(img, { yPercent: -10 }, { yPercent: 10 * (+img.dataset.speed * 4), ease: "none", scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true } }));

  /* Preise: Liste beim ersten Sichtkontakt animieren */
  ScrollTrigger.create({ trigger: plist, start: "top 85%", once: true, onEnter: () => renderPrices(true) });

  /* CTA + Footer */
  gsap.from(".cta__line > span", { yPercent: 110, duration: 1.2, stagger: .12, ease: "expo.out", scrollTrigger: { trigger: ".cta", start: "top 75%" } });
  gsap.from(".footer__word span", { yPercent: 100, opacity: 0, duration: 1.2, stagger: .06, ease: "expo.out", scrollTrigger: { trigger: ".footer", start: "top 90%" } });

  addEventListener("load", () => ScrollTrigger.refresh());
})();
