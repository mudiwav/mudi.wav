/*
 * Gemeinsame Logik aller Entwürfe:
 * Sprache (DE/EN), Öffnungsstatus, Öffnungszeiten, Schließtage (inkl. NRW-Feiertage),
 * Leistungen mit Kategorie-Wechsel, Team, Scroll-Effekte und die Buchungsstrecke.
 */
(function () {
  "use strict";
  const D = window.FADEN;
  const TZ = "Europe/Berlin";
  const LANG_KEY = "faden-lang";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Datum & Zeit ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const keyOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const dateOf = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
  const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  const toHHMM = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

  // Aktuelle Zeit in Krefeld, unabhängig von der Zeitzone des Besuchers
  function berlinNow() {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      }).formatToParts(new Date()).map((p) => [p.type, p.value])
    );
    const today = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day));
    return { today, key: keyOf(today), minutes: +parts.hour * 60 + +parts.minute };
  }

  // Ostersonntag (Gauß/Anonymer gregorianischer Algorithmus)
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(y, month - 1, day));
  }

  const holidayCache = {};
  function holidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    const e = easter(y);
    const map = {
      [`${y}-01-01`]: "neujahr",
      [keyOf(addDays(e, -2))]: "karfreitag",
      [keyOf(addDays(e, 1))]: "ostermontag",
      [`${y}-05-01`]: "maifeiertag",
      [keyOf(addDays(e, 39))]: "himmelfahrt",
      [keyOf(addDays(e, 50))]: "pfingstmontag",
      [keyOf(addDays(e, 60))]: "fronleichnam",
      [`${y}-10-03`]: "einheit",
      [`${y}-11-01`]: "allerheiligen",
      [`${y}-12-25`]: "weihnacht1",
      [`${y}-12-26`]: "weihnacht2",
    };
    return (holidayCache[y] = map);
  }

  /** Liefert die Öffnungszeit eines Tages und – falls abweichend – den Grund. */
  function dayInfo(key) {
    const d = dateOf(key);
    // Betriebsferien zuerst, damit ein Feiertag die Ferien nicht in zwei Einträge teilt
    const vac = D.vacations.find((v) => key >= v.from && key <= v.to);
    if (vac) return { hours: null, type: "vacation", label: vac[lang] };
    const hol = holidays(d.getUTCFullYear())[key];
    if (hol) return { hours: null, type: "holiday", label: D.holidayNames[hol][lang] };
    const sp = D.specialHours[key];
    if (sp) return { hours: sp.hours, type: "special", label: sp[lang] };
    const h = D.weeklyHours[d.getUTCDay()];
    return { hours: h, type: h ? "open" : "rest", label: h ? "" : t("reason.rest") };
  }

  /* ---------- Sprache ---------- */
  let lang = "de";
  try { lang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "de"; } catch (_) { /* privat */ }
  const locale = () => (lang === "de" ? "de-DE" : "en-GB");

  function t(key, vars) {
    let s = D.i18n[lang][key] ?? D.i18n.de[key] ?? key;
    if (vars) for (const k in vars) s = s.replace(`{${k}}`, vars[k]);
    return s;
  }
  const L = (obj) => obj[lang] || obj.de;

  const money = (v, decimals) =>
    new Intl.NumberFormat(locale(), {
      style: "currency", currency: "EUR",
      minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0,
    }).format(v);

  const weekdayName = (dow, style = "long") =>
    new Intl.DateTimeFormat(locale(), { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + dow)));
  const shortDate = (key) =>
    new Intl.DateTimeFormat(locale(), { weekday: "short", day: "numeric", month: lang === "de" ? "numeric" : "short", timeZone: "UTC" }).format(dateOf(key));
  const timeLabel = (hhmm) => (lang === "de" ? hhmm : hhmm);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Renderer ---------- */
  function renderStatus() {
    const now = berlinNow();
    const info = dayInfo(now.key);
    let open = false, text;
    if (info.hours && now.minutes >= toMin(info.hours[0]) && now.minutes < toMin(info.hours[1])) {
      open = true;
      text = t("status.open", { t: info.hours[1] });
    } else {
      for (let i = 0; i < 30; i++) {
        const d = addDays(now.today, i), k = keyOf(d), di = dayInfo(k);
        if (!di.hours) continue;
        if (i === 0 && now.minutes >= toMin(di.hours[0])) continue;
        const dayLabel = i === 0 ? t("status.today") : i === 1 ? t("status.tomorrow") : shortDate(k);
        text = t("status.closed", { d: dayLabel, t: di.hours[0] });
        break;
      }
    }
    document.querySelectorAll("[data-status]").forEach((el) => {
      el.dataset.state = open ? "open" : "closed";
      const label = el.querySelector("[data-status-text]") || el;
      label.textContent = text;
    });
  }

  function renderHours() {
    const now = berlinNow();
    const todayDow = now.today.getUTCDay();
    const order = [1, 2, 3, 4, 5, 6, 0];
    const html = order.map((dow) => {
      const h = D.weeklyHours[dow];
      const today = dow === todayDow;
      return `<li class="hours__row${today ? " is-today" : ""}${h ? "" : " is-closed"}">
        <span class="hours__day">${esc(weekdayName(dow))}${today ? `<em class="hours__badge">${esc(t("hours.today"))}</em>` : ""}</span>
        <span class="hours__time">${h ? `${h[0]} – ${h[1]}` : esc(t("hours.closed"))}</span></li>`;
    }).join("");
    document.querySelectorAll("[data-hours]").forEach((el) => (el.innerHTML = html));
    const ti = dayInfo(now.key);
    document.querySelectorAll("[data-today]").forEach((el) => {
      el.textContent = `${t("hours.todayCap")} · ${ti.hours ? `${ti.hours[0]} – ${ti.hours[1]}` : ti.label || t("hours.closed")}`;
    });

    // Abweichende Tage der nächsten 6 Wochen (Feiertage an Öffnungstagen, Ferien, verkürzte Tage)
    const items = [];
    let i = 0;
    while (i < 42) {
      const k = keyOf(addDays(now.today, i)), info = dayInfo(k);
      const regular = D.weeklyHours[dateOf(k).getUTCDay()];
      if (info.type === "vacation") {
        let j = i;
        while (j + 1 < 120 && dayInfo(keyOf(addDays(now.today, j + 1))).type === "vacation") j++;
        items.push({ from: k, to: j > i ? keyOf(addDays(now.today, j)) : null, label: info.label, hours: null });
        i = j + 1;
        continue;
      }
      if ((info.type === "holiday" && regular) || info.type === "special") {
        items.push({ from: k, label: info.label, hours: info.hours });
      }
      i++;
    }
    const sHtml = items.length
      ? items.map((it) => `<li class="special__row">
          <span class="special__date">${esc(shortDate(it.from))}${it.to ? ` – ${esc(shortDate(it.to))}` : ""}</span>
          <span class="special__label">${esc(it.label)}</span>
          <span class="special__time">${it.hours ? `${it.hours[0]} – ${it.hours[1]}` : esc(t("hours.closed"))}</span></li>`).join("")
      : `<li class="special__row special__row--empty">${esc(t("hours.none"))}</li>`;
    document.querySelectorAll("[data-special]").forEach((el) => (el.innerHTML = sHtml));
  }

  function priceHTML(s) {
    return `${s.from ? `<small>${esc(t("services.from"))}</small> ` : ""}${esc(money(s.price))}`;
  }

  // Leistungen mit Kategorie-Tabs. Beim Wechsel wird das Layout animiert neu aufgebaut.
  function setupServices(root) {
    const tabsEl = root.querySelector("[data-service-tabs]");
    const listEl = root.querySelector("[data-service-list]");
    let active = root.dataset.cat || D.categories[0].id;
    let busy = null;

    function drawTabs() {
      tabsEl.innerHTML = D.categories.map((c, i) => {
        const n = D.services.filter((s) => s.cat === c.id).length;
        return `<button type="button" role="tab" class="svc-tab" id="tab-${c.id}" data-cat="${c.id}"
          aria-selected="${c.id === active}" aria-controls="svc-panel" tabindex="${c.id === active ? 0 : -1}" style="--i:${i}">
          <span class="svc-tab__num">${pad(i + 1)}</span><span class="svc-tab__label">${esc(L(c))}</span><span class="svc-tab__count">${n}</span></button>`;
      }).join("");
    }
    function drawList() {
      const cat = D.categories.find((c) => c.id === active);
      root.dataset.cat = active;
      root.querySelectorAll("[data-service-label]").forEach((el) => (el.textContent = L(cat)));
      root.querySelectorAll("[data-service-index]").forEach((el) => (el.textContent = pad(D.categories.indexOf(cat) + 1)));
      const inCat = D.services.filter((s) => s.cat === active);
      root.querySelectorAll("[data-service-from]").forEach((el) => (el.textContent = `${t("services.from")} ${money(Math.min(...inCat.map((s) => s.price)))}`));
      root.querySelectorAll("[data-service-count]").forEach((el) => (el.textContent = inCat.length));
      listEl.setAttribute("aria-labelledby", `tab-${active}`);
      listEl.innerHTML = D.services.filter((s) => s.cat === active).map((s, i) => {
        const [name, desc] = L(s);
        return `<li class="svc" style="--i:${i}">
          <div class="svc__main"><h3 class="svc__name">${esc(name)}</h3><p class="svc__desc">${esc(desc)}</p></div>
          <span class="svc__dots" aria-hidden="true"></span>
          <div class="svc__meta"><span class="svc__dur">${s.duration} ${esc(t("services.min"))}</span><span class="svc__price">${priceHTML(s)}</span></div>
          <button type="button" class="svc__book" data-book-open data-service="${s.id}" aria-label="${esc(t("cta.book"))}: ${esc(name)}"><span aria-hidden="true">+</span></button>
        </li>`;
      }).join("");
    }
    function select(id, focus) {
      if (id === active) return;
      active = id;
      tabsEl.querySelectorAll(".svc-tab").forEach((b) => {
        const on = b.dataset.cat === id;
        b.setAttribute("aria-selected", on);
        b.tabIndex = on ? 0 : -1;
        if (on && focus) b.focus();
      });
      clearTimeout(busy);
      if (reduceMotion.matches) { drawList(); return; }
      root.classList.add("is-switching");
      busy = setTimeout(() => {
        drawList();
        root.classList.remove("is-switching");
        root.classList.add("is-entering");
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("is-entering")));
      }, 260);
    }
    tabsEl.addEventListener("click", (e) => {
      const b = e.target.closest(".svc-tab");
      if (b) select(b.dataset.cat);
    });
    tabsEl.addEventListener("keydown", (e) => {
      const idx = D.categories.findIndex((c) => c.id === active);
      let n = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (idx + 1) % D.categories.length;
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (idx - 1 + D.categories.length) % D.categories.length;
      if (e.key === "Home") n = 0;
      if (e.key === "End") n = D.categories.length - 1;
      if (n !== null) { e.preventDefault(); select(D.categories[n].id, true); }
    });
    return () => { drawTabs(); drawList(); };
  }

  function renderTeam() {
    const html = D.team.map((m, i) => {
      const [role, bio] = L(m);
      const days = m.workdays.map((d) => weekdayName(d, "short")).join(" · ");
      return `<li class="member" style="--i:${i}">
        <div class="member__mono" aria-hidden="true"><span>${esc(m.initials)}</span></div>
        <div class="member__body">
          <p class="member__role">${esc(role)}</p>
          <h3 class="member__name">${esc(m.name)}</h3>
          <p class="member__bio">${esc(bio)}</p>
          <p class="member__days">${esc(days)}</p>
          <button type="button" class="member__book" data-book-open data-stylist="${m.id}">${esc(t("cta.book"))} <span aria-hidden="true">→</span></button>
        </div></li>`;
    }).join("");
    document.querySelectorAll("[data-team]").forEach((el) => (el.innerHTML = html));
  }

  function renderStatic() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-t]").forEach((el) => {
      const n = +el.dataset.tRepeat || 1;
      el.textContent = n > 1 ? Array(n).fill(t(el.dataset.t)).join(" · ") + " · " : t(el.dataset.t);
    });
    document.querySelectorAll("[data-t-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.tAria)));
    document.querySelectorAll("[data-contact]").forEach((el) => (el.textContent = D.contact[el.dataset.contact]));
    document.querySelectorAll("[data-href]").forEach((el) => (el.href = D.contact[el.dataset.href]));
    document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
    // Laufband aus Leistungsnamen (zweimal hintereinander für eine nahtlose Schleife)
    document.querySelectorAll("[data-marquee]").forEach((el) => {
      const items = el.dataset.marquee.split(",").map((id) => D.services.find((s) => s.id === id)).filter(Boolean)
        .map((s) => `<span>${esc(L(s)[0])}</span><b>✦</b>`).join("");
      el.innerHTML = items + items;
    });
    document.querySelectorAll("[data-lang-toggle]").forEach((el) => {
      el.setAttribute("aria-label", t("lang.switch"));
      el.setAttribute("title", t("lang.switch"));
      const s = el.querySelector("[data-lang-label]");
      if (s) s.textContent = t("lang.short");
    });
  }

  const serviceRenderers = [];
  function renderAll() {
    renderStatic();
    renderStatus();
    renderHours();
    renderTeam();
    serviceRenderers.forEach((fn) => fn());
    if (booking.isOpen()) booking.redraw();
    document.dispatchEvent(new CustomEvent("faden:render", { detail: { lang } }));
  }

  function setLang(next) {
    lang = next;
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) { /* privat */ }
    document.documentElement.classList.add("is-relang");
    setTimeout(() => {
      renderAll();
      document.documentElement.classList.remove("is-relang");
    }, reduceMotion.matches ? 0 : 180);
  }

  /* ---------- Buchung ---------- */
  const booking = (() => {
    const MAX_DAYS = 56, LEAD_MIN = 120, STEP = 15;
    let dlg, state = {}, step = 1, monthOffset = 0;

    function skilled(serviceId) {
      const s = D.services.find((x) => x.id === serviceId);
      return D.team.filter((m) => m.skills.includes(s.cat));
    }
    function workingOn(key) {
      const dow = dateOf(key).getUTCDay();
      const pool = state.stylist === "any" ? skilled(state.service) : D.team.filter((m) => m.id === state.stylist);
      return pool.filter((m) => m.workdays.includes(dow));
    }
    function slotsFor(key) {
      const info = dayInfo(key);
      if (!info.hours || !state.service || !workingOn(key).length) return [];
      const dur = D.services.find((x) => x.id === state.service).duration;
      const now = berlinNow();
      const start = toMin(info.hours[0]), end = toMin(info.hours[1]);
      const out = [];
      for (let m = start; m + dur <= end; m += STEP) {
        if (key === now.key && m < now.minutes + LEAD_MIN) continue;
        out.push(toHHMM(m));
      }
      return out;
    }
    function dayState(key) {
      const now = berlinNow();
      const diff = Math.round((dateOf(key) - now.today) / 86400000);
      if (diff < 0 || diff > MAX_DAYS) return { ok: false, why: "" };
      const info = dayInfo(key);
      if (!info.hours) return { ok: false, why: info.label };
      if (!workingOn(key).length) return { ok: false, why: "—" };
      if (!slotsFor(key).length) return { ok: false, why: t("bk.noSlots") };
      return { ok: true, why: info.type === "special" ? `${info.label} ${info.hours[0]}–${info.hours[1]}` : "" };
    }

    function build() {
      dlg = document.createElement("dialog");
      dlg.className = "bk";
      dlg.setAttribute("aria-labelledby", "bk-title");
      dlg.innerHTML = `
        <div class="bk__panel">
          <header class="bk__head">
            <p class="bk__kicker" data-bk-brand>${esc(D.brand)}</p>
            <h2 class="bk__title" id="bk-title" tabindex="-1"></h2>
            <button type="button" class="bk__close" data-bk-close><span aria-hidden="true">×</span></button>
            <ol class="bk__steps" data-bk-steps></ol>
          </header>
          <div class="bk__body" data-bk-body></div>
          <footer class="bk__foot">
            <button type="button" class="bk__back" data-bk-back></button>
            <p class="bk__sum" data-bk-sum aria-live="polite"></p>
          </footer>
        </div>`;
      document.body.appendChild(dlg);
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) close();
        if (e.target.closest("[data-bk-close]")) close();
        if (e.target.closest("[data-bk-back]")) go(step - 1);
        const pick = e.target.closest("[data-pick]");
        if (pick && !pick.disabled) choose(pick.dataset.pick, pick.dataset.value);
        const mo = e.target.closest("[data-month]");
        if (mo && !mo.disabled) { monthOffset += +mo.dataset.month; draw(); }
      });
      dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    }

    function open(opts = {}) {
      if (!dlg) build();
      state = { service: null, stylist: null, date: null, time: null };
      monthOffset = 0;
      step = 1;
      if (opts.service) { state.service = opts.service; step = 2; }
      if (opts.stylist) { state.stylist = opts.stylist; }
      if (opts.service && opts.stylist) step = 3;
      draw();
      dlg.showModal();
      document.documentElement.classList.add("bk-open");
      requestAnimationFrame(() => dlg.classList.add("is-open"));
      dlg.querySelector("#bk-title").focus();
    }
    function close() {
      dlg.classList.remove("is-open");
      document.documentElement.classList.remove("bk-open");
      setTimeout(() => dlg.close(), reduceMotion.matches ? 0 : 320);
    }
    function go(n) {
      if (n < 1) return;
      step = n;
      draw(true);
    }
    function choose(kind, value) {
      if (kind === "service") {
        state.service = value;
        // Gewählte Person kann die neue Leistung evtl. nicht – dann zurücksetzen
        if (state.stylist && state.stylist !== "any" && !skilled(value).some((m) => m.id === state.stylist)) state.stylist = null;
        state.date = state.time = null;
        go(state.stylist ? 3 : 2);
      } else if (kind === "stylist") {
        state.stylist = value; state.date = state.time = null; go(3);
      } else if (kind === "date") {
        state.date = value; state.time = null; go(4);
      } else if (kind === "time") {
        state.time = value; go(5);
      }
    }

    const stepKeys = ["bk.step1", "bk.step2", "bk.step3", "bk.step4", "bk.step5"];
    function draw(animate) {
      dlg.querySelector("#bk-title").textContent = t("bk.title");
      dlg.querySelector("[data-bk-close]").setAttribute("aria-label", t("bk.close"));
      dlg.querySelector("[data-bk-steps]").innerHTML = stepKeys.map((k, i) =>
        `<li class="${i + 1 === step ? "is-current" : i + 1 < step ? "is-done" : ""}"${i + 1 === step ? ' aria-current="step"' : ""}><span>${i + 1}</span> ${esc(t(k))}</li>`).join("");
      const back = dlg.querySelector("[data-bk-back]");
      back.textContent = `← ${t("bk.back")}`;
      back.hidden = step === 1;
      const body = dlg.querySelector("[data-bk-body]");
      body.innerHTML = `<div class="bk__step${animate && !reduceMotion.matches ? " is-anim" : ""}">${[null, s1, s2, s3, s4, s5][step]()}</div>`;
      const svc = state.service && D.services.find((x) => x.id === state.service);
      dlg.querySelector("[data-bk-sum]").innerHTML = svc
        ? `<strong>${esc(L(svc)[0])}</strong> · ${svc.from ? esc(t("services.from")) + " " : ""}${esc(money(svc.price * (1 - D.onlineDiscount), true))} <span class="bk__strike">${esc(money(svc.price))}</span>`
        : esc(t("offer.long"));
      if (animate) { const h = body.querySelector("h3"); if (h) h.focus(); }
    }

    function s1() {
      return `<h3 class="bk__h" tabindex="-1">${esc(t("bk.step1"))}</h3>` + D.categories.map((c) => `
        <fieldset class="bk__group"><legend>${esc(L(c))}</legend>
        ${D.services.filter((s) => s.cat === c.id).map((s) => `
          <button type="button" class="bk__opt${state.service === s.id ? " is-sel" : ""}" data-pick="service" data-value="${s.id}">
            <span class="bk__opt-main">${esc(L(s)[0])}<small>${s.duration} ${esc(t("services.min"))}</small></span>
            <span class="bk__opt-price">${priceHTML(s)}</span>
          </button>`).join("")}
        </fieldset>`).join("");
    }
    function s2() {
      const list = skilled(state.service);
      return `<h3 class="bk__h" tabindex="-1">${esc(t("bk.step2"))}</h3><div class="bk__grid">
        <button type="button" class="bk__opt bk__opt--person${state.stylist === "any" ? " is-sel" : ""}" data-pick="stylist" data-value="any">
          <span class="bk__mono" aria-hidden="true">✦</span><span class="bk__opt-main">${esc(t("bk.any"))}<small>${esc(t("bk.anySub"))}</small></span></button>
        ${list.map((m) => `
          <button type="button" class="bk__opt bk__opt--person${state.stylist === m.id ? " is-sel" : ""}" data-pick="stylist" data-value="${m.id}">
            <span class="bk__mono" aria-hidden="true">${esc(m.initials)}</span>
            <span class="bk__opt-main">${esc(m.name)}<small>${esc(L(m)[0])} · ${m.workdays.map((d) => esc(weekdayName(d, "short"))).join(", ")}</small></span>
          </button>`).join("")}</div>`;
    }
    function s3() {
      const now = berlinNow();
      const first = new Date(Date.UTC(now.today.getUTCFullYear(), now.today.getUTCMonth() + monthOffset, 1));
      const last = addDays(now.today, MAX_DAYS);
      const monthName = new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
      const lead = (first.getUTCDay() + 6) % 7; // Montag zuerst
      const daysIn = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      const wd = t("bk.weekdays").split(",");
      let cells = "";
      for (let i = 0; i < lead; i++) cells += `<span class="bk__day is-pad" aria-hidden="true"></span>`;
      for (let d = 1; d <= daysIn; d++) {
        const k = keyOf(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), d)));
        const st = dayState(k);
        const full = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(dateOf(k));
        cells += `<button type="button" class="bk__day${k === now.key ? " is-today" : ""}${state.date === k ? " is-sel" : ""}${st.why && !st.ok ? " is-closed" : ""}"
          data-pick="date" data-value="${k}" ${st.ok ? "" : "disabled"} aria-label="${esc(full)}${st.why ? ` – ${esc(st.why)}` : ""}" ${st.why ? `title="${esc(st.why)}"` : ""}>${d}</button>`;
      }
      const canPrev = monthOffset > 0;
      const canNext = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1)) <= last;
      return `<h3 class="bk__h" tabindex="-1">${esc(t("bk.step3"))}</h3>
        <div class="bk__cal">
          <div class="bk__cal-head">
            <button type="button" class="bk__mnav" data-month="-1" ${canPrev ? "" : "disabled"} aria-label="‹">‹</button>
            <strong>${esc(monthName)}</strong>
            <button type="button" class="bk__mnav" data-month="1" ${canNext ? "" : "disabled"} aria-label="›">›</button>
          </div>
          <div class="bk__wd" aria-hidden="true">${wd.map((w) => `<span>${esc(w)}</span>`).join("")}</div>
          <div class="bk__days">${cells}</div>
        </div>`;
    }
    function s4() {
      const slots = slotsFor(state.date);
      const full = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(dateOf(state.date));
      return `<h3 class="bk__h" tabindex="-1">${esc(t("bk.step4"))} · ${esc(full)}</h3>` +
        (slots.length
          ? `<div class="bk__slots">${slots.map((s) => `<button type="button" class="bk__slot${state.time === s ? " is-sel" : ""}" data-pick="time" data-value="${s}">${timeLabel(s)}</button>`).join("")}</div>`
          : `<p class="bk__empty">${esc(t("bk.noSlots"))}</p>`);
    }
    function s5() {
      const svc = D.services.find((x) => x.id === state.service);
      const who = state.stylist === "any" ? t("bk.any") : D.team.find((m) => m.id === state.stylist).name;
      const full = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(dateOf(state.date));
      const disc = svc.price * D.onlineDiscount;
      const pre = svc.from ? `${t("services.from")} ` : "";
      return `<h3 class="bk__h" tabindex="-1">${esc(t("bk.step5"))}</h3>
        <dl class="bk__summary">
          <div><dt>${esc(t("bk.service"))}</dt><dd>${esc(L(svc)[0])} <small>(${svc.duration} ${esc(t("services.min"))})</small></dd></div>
          <div><dt>${esc(t("bk.stylist"))}</dt><dd>${esc(who)}</dd></div>
          <div><dt>${esc(t("bk.when"))}</dt><dd>${esc(full)}, ${state.time}</dd></div>
          <div><dt>${esc(t("bk.price"))}</dt><dd>${esc(pre + money(svc.price, true))}</dd></div>
          <div class="is-discount"><dt>${esc(t("bk.discount"))}</dt><dd>− ${esc(money(disc, true))}</dd></div>
          <div class="is-total"><dt>${esc(t("bk.total"))}</dt><dd>${esc(pre + money(svc.price - disc, true))}</dd></div>
        </dl>
        ${svc.from ? `<p class="bk__note">${esc(t("bk.fromNote"))}</p>` : ""}
        <button type="button" class="bk__confirm" disabled aria-describedby="bk-demo">${esc(t("bk.confirm"))}</button>
        <p class="bk__demo" id="bk-demo">${esc(t("bk.demo"))}</p>`;
    }

    return { open, isOpen: () => !!(dlg && dlg.open), redraw: () => draw(false) };
  })();

  /* ---------- Interaktion ---------- */
  function setupInteractions() {
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-book-open]");
      if (b) { e.preventDefault(); booking.open({ service: b.dataset.service, stylist: b.dataset.stylist }); return; }
      const l = e.target.closest("[data-lang-toggle]");
      if (l) { setLang(lang === "de" ? "en" : "de"); return; }
      const n = e.target.closest("[data-nav-toggle]");
      if (n) { toggleNav(); return; }
      if (e.target.closest(".site-nav a") && document.documentElement.classList.contains("nav-open")) toggleNav(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.documentElement.classList.contains("nav-open")) toggleNav(false);
    });

    function toggleNav(force) {
      const on = force ?? !document.documentElement.classList.contains("nav-open");
      document.documentElement.classList.toggle("nav-open", on);
      document.querySelectorAll("[data-nav-toggle]").forEach((b) => {
        b.setAttribute("aria-expanded", on);
        const s = b.querySelector("[data-nav-label]");
        if (s) s.textContent = t(on ? "nav.close" : "nav.menu");
      });
    }

    // Kopfzeile beim Scrollen
    const onScroll = () => {
      document.documentElement.classList.toggle("is-scrolled", window.scrollY > 24);
      document.documentElement.style.setProperty("--scroll", Math.min(window.scrollY / window.innerHeight, 1).toFixed(3));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // Sanftes Einblenden beim Scrollen
    const els = document.querySelectorAll("[data-reveal]");
    if ("IntersectionObserver" in window && !reduceMotion.matches) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
      els.forEach((el) => io.observe(el));
    } else {
      els.forEach((el) => el.classList.add("is-in"));
    }

    // Öffnungsstatus jede Minute aktualisieren
    setInterval(renderStatus, 60000);
  }

  function init() {
    document.documentElement.classList.add("js");
    document.querySelectorAll("[data-services]").forEach((root) => serviceRenderers.push(setupServices(root)));
    renderAll();
    setupInteractions();
    requestAnimationFrame(() => document.documentElement.classList.add("is-ready"));
  }

  // Für Tests und Entwürfe zugänglich
  window.FADENUI = { dayInfo, holidays, berlinNow, setLang, openBooking: (o) => booking.open(o || {}), get lang() { return lang; } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
