/**
 * End-to-End-Test im echten Browser (Playwright, Chromium).
 * Startet den gebauten Server mit einer frischen Test-Datenbank und prüft alle Abläufe.
 *
 *   npm run build && npm run test:e2e
 *
 * Optional: BASE=http://localhost:3000 testet einen bereits laufenden Server
 * (dann wird dessen Datenbank verwendet).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require("playwright");
} catch {
  console.error("Playwright fehlt: npm i -D playwright && npx playwright install chromium");
  process.exit(1);
}
const { chromium, devices } = playwright;

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, "e2e", "out");
fs.mkdirSync(outDir, { recursive: true });
const PASSWORD = "e2e-passwort-123";

/* ---------- Lokaler SMTP-Testserver: nimmt Mails an und hält sie im Speicher ---------- */
const mails = [];
let smtpPort = null;
function startSmtpSink() {
  return new Promise((resolve) => {
    const srv = net.createServer((sock) => {
      sock.setEncoding("utf8");
      let buf = "", inData = false, cur = { from: "", to: [], raw: "" };
      sock.write("220 faden-test ESMTP\r\n");
      sock.on("data", (chunk) => {
        buf += chunk;
        for (;;) {
          if (inData) {
            const end = buf.indexOf("\r\n.\r\n");
            if (end < 0) return;
            cur.raw = buf.slice(0, end).replace(/\r\n\.\./g, "\r\n.");
            buf = buf.slice(end + 5);
            inData = false;
            mails.push({ ...cur, text: decodeMail(cur.raw) });
            cur = { from: "", to: [], raw: "" };
            sock.write("250 OK\r\n");
            continue;
          }
          const i = buf.indexOf("\r\n");
          if (i < 0) return;
          const line = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const cmd = line.slice(0, 4).toUpperCase();
          if (cmd === "EHLO") sock.write("250-faden-test\r\n250-8BITMIME\r\n250 SMTPUTF8\r\n");
          else if (cmd === "HELO") sock.write("250 faden-test\r\n");
          else if (cmd === "MAIL") { cur.from = line.replace(/^MAIL FROM:\s*/i, ""); sock.write("250 OK\r\n"); }
          else if (cmd === "RCPT") { cur.to.push(line.replace(/^RCPT TO:\s*<?([^>\s]+)>?.*$/i, "$1")); sock.write("250 OK\r\n"); }
          else if (cmd === "DATA") { inData = true; sock.write("354 Ende mit <CRLF>.<CRLF>\r\n"); }
          else if (cmd === "QUIT") { sock.end("221 Tschüss\r\n"); return; }
          else sock.write("250 OK\r\n");
        }
      });
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}
/** Grobe Dekodierung (Quoted-Printable, Base64-Teile, MIME-Betreffzeilen) für Text-Vergleiche */
function decodeMail(raw) {
  let out = raw.replace(/=\?utf-8\?([QB])\?([^?]*)\?=/gi, (_, enc, txt) =>
    enc.toUpperCase() === "B" ? Buffer.from(txt, "base64").toString("utf8") : Buffer.from(txt.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8"));
  out = out.replace(/=\r\n/g, "").replace(/(?:=[0-9A-F]{2})+/gi, (m) => Buffer.from(m.split("=").slice(1).map((h) => parseInt(h, 16))).toString("utf8"));
  out += "\n" + [...raw.matchAll(/Content-Transfer-Encoding: base64\r\n(?:[^\r\n]+\r\n)*\r\n([A-Za-z0-9+/=\r\n]+)/g)].map((m) => Buffer.from(m[1].replace(/\s/g, ""), "base64").toString("utf8")).join("\n");
  return out;
}
async function waitForMail(pred, label, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const m = mails.find(pred);
    if (m) return m;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`E-Mail nicht angekommen: ${label}`);
}

let server;
let smtp;
let BASE = process.env.BASE;
let DB_FILE = null; // nur bei eigenem Testserver: erlaubt vergangene Termine für Bewertungen
if (!BASE) {
  smtp = await startSmtpSink();
  smtpPort = smtp.address().port;
  const port = 3200 + Math.floor(Math.random() * 500);
  const db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "faden-e2e-")), "test.db");
  DB_FILE = db;
  BASE = `http://localhost:${port}`;
  server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], {
    cwd: root,
    env: {
      ...process.env, DATABASE_PATH: db, ADMIN_PASSWORD: PASSWORD, SITE_URL: BASE, NODE_ENV: "production",
      SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtpPort), SMTP_TLS: "none", SMTP_USER: "", SMTP_PASS: "",
      MAIL_FROM: "FADEN Krefeld <termine@faden.test>", MAIL_REPLY_TO: "hallo@faden.test", MAIL_NOTIFY: "team@faden.test",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => { const s = String(d); if (!s.includes("ExperimentalWarning") && !s.includes("--trace-warnings")) process.stderr.write(s); });
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(BASE + "/robots.txt")).ok; } catch { /* startet noch */ }
    if (!up) await new Promise((r) => setTimeout(r, 500));
  }
  if (!up) {
    console.error("Server startet nicht – wurde vorher `npm run build` ausgeführt?");
    server.kill();
    smtp.close();
    process.exit(1);
  }
}

const results = [];
const problems = [];
let activePage = null; // für Screenshots bei Fehlern
async function check(name, fn) {
  try {
    await fn();
    results.push(`✓ ${name}`);
  } catch (e) {
    results.push(`✗ ${name}\n    ${String(e.message).split("\n")[0]}`);
    problems.push(name);
    await activePage?.screenshot({ path: path.join(outDir, `fehler-${problems.length}.png`) }).catch(() => {});
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

const browser = await chromium.launch();
const consoleErrors = [];
const watch = (page, label) => {
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // absichtlich provozierte 4xx-Antworten (Doppelbuchung, Validierung, 404-Test) sind keine Fehler
    if (/Failed to load resource: the server responded with a status of 4(00|04|09)/.test(m.text())) return;
    consoleErrors.push(`${label}: ${m.text()}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`${label}: ${e.message}`));
};

/**
 * Kein Element ragt seitlich aus dem Bild. body hat overflow-x: clip, deshalb reicht
 * scrollWidth nicht – abgeschnittener Text fiele sonst nicht auf. Elemente in
 * absichtlich wischbaren oder beschnittenen Bereichen (overflow ≠ visible) zählen nicht.
 */
async function noOverflow(page) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(o <= 0, `horizontaler Überlauf ${o}px`);
  const out = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const clipped = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== "visible") return true;
      }
      return false;
    };
    const bad = [];
    for (const el of document.body.querySelectorAll("*")) {
      const st = getComputedStyle(el);
      if (st.position === "fixed" || st.visibility === "hidden" || st.display === "none") continue;
      if (el.closest("dialog:not([open]), .site-nav, .skip, [aria-hidden='true'], svg")) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if ((r.right > W + 1 || r.left < -1) && !clipped(el)) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} (${Math.round(r.left)}…${Math.round(r.right)})`);
    }
    return bad;
  });
  expect(out.length === 0, `ragt aus dem Bild: ${out.slice(0, 4).join(", ")}`);
}

/** Bucht über die Oberfläche bis zur Bestätigung; gibt die Seite im Erfolgszustand zurück */
async function bookViaUi(page, { stylistName, nextMonth = false, scope = page.locator("dialog.bk") }) {
  const dlg = scope;
  await dlg.locator(".flow__step").waitFor();
  if (stylistName) await dlg.getByRole("button", { name: new RegExp(stylistName) }).click();
  // nächster Monat: Termin sicher mehr als 24 Stunden entfernt (für den Storno-Test)
  if (nextMonth) {
    await dlg.locator(".cal__days:not(.is-loading)").waitFor();
    await dlg.getByRole("button", { name: "Nächster Monat" }).click();
  }
  const day = dlg.locator(".cal__days:not(.is-loading) button.day:not(:disabled)").first();
  await day.waitFor({ timeout: 10000 });
  await day.click();
  const slot = dlg.locator(".slot").first();
  await slot.waitFor({ timeout: 10000 });
  const time = await slot.textContent();
  await slot.click();
  return time;
}

try {
  /* ---------------- Desktop ---------------- */
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await desk.newPage();
  activePage = page;
  watch(page, "desktop");

  await check("Startseite lädt mit Status, Schrift Imbue und ohne Überlauf", async () => {
    const res = await page.goto(BASE + "/", { waitUntil: "networkidle" });
    expect(res.status() === 200, `Status ${res.status()}`);
    expect((await page.locator("html").getAttribute("lang")) === "de", "lang≠de");
    const status = await page.locator(".topbar .status").textContent();
    expect(/geöffnet|Geschlossen/.test(status), `Status-Text: ${status}`);
    const ff = await page.evaluate(async () => { await document.fonts.ready; return [getComputedStyle(document.querySelector(".hero__title")).fontFamily, document.fonts.check("300 40px imbue")]; });
    expect(ff[0].startsWith('"imbue"') || ff[0].startsWith("imbue"), `Hero-Schrift: ${ff[0]}`);
    await noOverflow(page);
    await page.screenshot({ path: path.join(outDir, "desktop-start.png") });
  });

  await check("Leistungs-Tabs wechseln Kategorie (Maus und Tastatur)", async () => {
    await page.getByRole("tab", { name: /Herren/ }).click();
    await page.waitForTimeout(700);
    expect((await page.getByRole("tab", { name: /Herren/ }).getAttribute("aria-selected")) === "true", "Herren nicht aktiv");
    expect(await page.locator("#svc-panel").getByText("Skin Fade", { exact: false }).count() > 0 || await page.locator("#svc-panel .svc__name").count() > 0, "keine Leistungen");
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(700);
    expect((await page.getByRole("tab", { name: /Bart/ }).getAttribute("aria-selected")) === "true", "Pfeiltaste wechselt nicht");
    expect((await page.locator(".svc-index").textContent()).trim() === "03", "Konturzahl nicht 03");
  });

  let token;
  await check("Buchung über „+“: Panel, Kalender, Uhrzeit, Formular-Prüfung, Bestätigung", async () => {
    await page.getByRole("tab", { name: /Herren/ }).click();
    await page.waitForTimeout(600);
    await page.locator("#svc-panel .svc__book").first().click();
    const dlg = page.locator("dialog.bk");
    await dlg.waitFor({ state: "visible" });
    expect((await dlg.locator(".flow__kicker").textContent()).includes("2"), "startet nicht bei Schritt 2");
    await bookViaUi(page, { stylistName: "Deniz", nextMonth: true });
    // leeres Formular → Fehlermeldungen
    await dlg.getByRole("button", { name: "Verbindlich buchen" }).click();
    expect(await dlg.locator(".field__err").count() >= 4, "Fehlermeldungen fehlen");
    await dlg.getByLabel("Vor- und Nachname").fill("Alex Test");
    await dlg.getByLabel("E-Mail").fill("alex@example.com");
    await dlg.getByLabel("Telefon").fill("0151 2345678");
    await dlg.getByLabel(/einverstanden/).check();
    expect((await dlg.locator(".summary .is-discount").textContent()).includes("−"), "Rabatt fehlt");
    await dlg.getByRole("button", { name: "Verbindlich buchen" }).click();
    await dlg.getByText("Dein Termin steht.").waitFor({ timeout: 10000 });
    const code = await dlg.locator(".done__code").textContent();
    expect(/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(code), `Code ${code}`);
    await page.screenshot({ path: path.join(outDir, "desktop-buchung-fertig.png") });
    const link = await dlg.getByRole("link", { name: "Termin ansehen" }).getAttribute("href");
    token = link.split("/").pop();
    if (smtpPort) {
      const m = await waitForMail((x) => x.to.includes("alex@example.com") && x.text.includes(token), "Bestätigung an Kund:in");
      expect(/Subject: Terminbest(ä|=C3=A4)tigung FADEN/.test(m.text) || m.text.includes("Terminbestätigung FADEN"), "Betreff falsch");
      expect(m.raw.includes("text/calendar") && m.text.includes("METHOD:PUBLISH"), "Kalender-Anhang fehlt");
      expect(m.text.includes(`${BASE}/termin/${token}`), "Termin-Link fehlt");
      expect(m.raw.includes("text/html") && m.raw.includes("text/plain"), "HTML- oder Textteil fehlt");
      expect(/Reply-To: hallo@faden\.test/i.test(m.raw), "Reply-To fehlt");
      expect(m.from.includes("termine@faden.test"), `Absender ${m.from}`);
      await waitForMail((x) => x.to.includes("team@faden.test") && x.text.includes("Neue Online-Buchung") && x.text.includes("Alex Test"), "Kopie an den Salon");
    }
    await dlg.getByRole("button", { name: "Buchung schließen" }).click();
    await page.waitForTimeout(600);
    expect(!(await dlg.evaluate((d) => d.open)), "Panel bleibt offen");
  });

  await check("Doppelbuchung wird vom Server abgewiesen (409)", async () => {
    const r = await page.evaluate(async () => {
      const days = await (await fetch("/api/availability/days?service=fade&stylist=deniz&month=" + new Date().toISOString().slice(0, 7))).json();
      let date = days.days.find((d) => d.ok)?.date;
      if (!date) {
        const d2 = new Date(); d2.setUTCMonth(d2.getUTCMonth() + 1);
        date = (await (await fetch("/api/availability/days?service=fade&stylist=deniz&month=" + d2.toISOString().slice(0, 7))).json()).days.find((d) => d.ok)?.date;
      }
      const slots = (await (await fetch(`/api/availability/slots?service=fade&stylist=deniz&date=${date}`)).json()).slots;
      const body = { service: "fade", stylist: "deniz", date, time: slots[0], name: "Doppel Test", email: "d@example.com", phone: "0151 1111111", note: "", consent: true, lang: "de" };
      const post = () => fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.status);
      const a = await post();
      const b = await post();
      const after = (await (await fetch(`/api/availability/slots?service=fade&stylist=deniz&date=${date}`)).json()).slots;
      return { a, b, gone: !after.includes(slots[0]) };
    });
    expect(r.a === 201 && r.b === 409, `Status ${r.a}/${r.b}`);
    expect(r.gone, "Uhrzeit ist noch frei");
  });

  await check("Server lehnt fremde Herkunft, ungültige Daten und Bots ab", async () => {
    const foreign = await fetch(BASE + "/api/bookings", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://evil.example" }, body: "{}" });
    expect(foreign.status === 403, `fremde Herkunft: ${foreign.status}`);
    const r = await page.evaluate(async () => {
      const post = (b) => fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      const bad = await post({ service: "fade", stylist: "lena", date: "2099-01-01", time: "10:00", name: "A", email: "x", phone: "1", consent: false });
      const bot = await post({ service: "fade", stylist: "any", date: "2099-01-01", time: "10:00", name: "Bot", email: "b@b.de", phone: "0151 1234567", consent: true, website: "http://spam" });
      return { bad: bad.status, fields: Object.keys((await bad.json()).fields ?? {}), bot: bot.status };
    });
    expect(r.bad === 400 && r.fields.includes("email") && r.fields.includes("consent"), `Validierung: ${JSON.stringify(r)}`);
    expect(r.bot === 201, "Honeypot-Antwort");
  });

  await check("Termin-Link zeigt Buchung, Stornieren mit Rückfrage", async () => {
    await page.goto(`${BASE}/termin/${token}`, { waitUntil: "networkidle" });
    expect((await page.locator(".ticket__status").textContent()) === "Bestätigt", "nicht bestätigt");
    await page.getByRole("button", { name: "Termin stornieren" }).click();
    await page.getByRole("button", { name: "Ja, stornieren" }).click();
    await page.locator(".ticket__status.is-cancelled").waitFor({ timeout: 10000 });
    if (smtpPort) {
      const m = await waitForMail((x) => x.to.includes("alex@example.com") && x.text.includes("METHOD:CANCEL"), "Storno-Bestätigung");
      expect(m.text.includes("Termin storniert"), "Storno-Betreff fehlt");
      await waitForMail((x) => x.to.includes("team@faden.test") && x.text.includes("Online storniert"), "Storno-Kopie an den Salon");
    }
    expect(await page.getByRole("link", { name: "Neuen Termin buchen" }).count() === 1, "kein Link für neuen Termin");
    // kurzfristiger Termin (< 24 h): kein Online-Storno, sondern Hinweis zum Anrufen
    const soon = await page.evaluate(async () => {
      const now = new Date(Date.now() + 26 * 3600e3);
      for (let i = 0; i < 2; i++) {
        const m = new Date(); m.setUTCMonth(m.getUTCMonth() + i);
        const days = (await (await fetch("/api/availability/days?service=maschine&stylist=any&month=" + m.toISOString().slice(0, 7))).json()).days.filter((d) => d.ok);
        for (const d of days) {
          const slots = (await (await fetch(`/api/availability/slots?service=maschine&stylist=any&date=${d.date}`)).json()).slots;
          const slot = slots.find((s) => new Date(`${d.date}T${s}:00+01:00`) < now);
          if (slot) {
            const r = await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ service: "maschine", stylist: "any", date: d.date, time: slot, name: "Kurz Fristig", email: "k@example.com", phone: "0151 2222222", note: "", consent: true, lang: "de" }) });
            return (await r.json()).token;
          }
        }
      }
      return null;
    });
    if (soon) {
      await page.goto(`${BASE}/termin/${soon}`, { waitUntil: "networkidle" });
      expect(await page.getByRole("button", { name: "Termin stornieren" }).count() === 0, "Storno trotz < 24 h möglich");
      expect(await page.getByText(/bis 24 Stunden vorher/).count() === 1, "Hinweis „anrufen“ fehlt");
      const api = await page.evaluate((tk) => fetch(`/api/bookings/${tk}/cancel`, { method: "POST" }).then((r) => r.status), soon);
      expect(api === 409, `API-Storno < 24 h: ${api}`);
    }
    const unknown = await page.goto(`${BASE}/termin/${"0".repeat(32)}`);
    expect(unknown.status() === 404, `unbekannter Link: ${unknown.status()}`);
  });

  await check("Sprachwechsel nach Englisch und zurück", async () => {
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Read in English" }).click();
    await page.waitForURL(BASE + "/en");
    expect((await page.locator("html").getAttribute("lang")) === "en", "lang≠en");
    expect((await page.locator(".hero__title").textContent()).includes("Your cut."), "kein englischer Titel");
    await page.locator(".lang-btn").click();
    await page.waitForURL(BASE + "/");
    expect((await page.locator("html").getAttribute("lang")) === "de", "zurück: lang≠de");
  });

  await check("Seiten, Weiterleitungen und 404", async () => {
    for (const [p, code] of [["/impressum", 200], ["/en/datenschutz", 200], ["/termin", 200], ["/gibt-es-nicht", 404], ["/en/nope", 404], ["/admin/nope", 404], ["/sitemap.xml", 200]]) {
      const r = await fetch(BASE + p, { redirect: "manual" });
      expect(r.status === code, `${p}: ${r.status}`);
    }
    const red = await fetch(BASE + "/de/impressum", { redirect: "manual" });
    expect(red.status === 308 && red.headers.get("location").endsWith("/impressum"), "/de-Weiterleitung");
    const h = await fetch(BASE + "/");
    expect(h.headers.get("x-robots-tag") === "noindex, nofollow", "noindex fehlt");
    expect((h.headers.get("content-security-policy") ?? "").includes("frame-ancestors 'none'"), "CSP fehlt");
  });

  await check("Buchungsseite /termin mit Vorauswahl aus Team-Link", async () => {
    await page.goto(BASE + "/termin?stylist=lena", { waitUntil: "networkidle" });
    expect((await page.locator(".flow__h").textContent()).includes("Lena"), "Leistungen von Lena fehlt");
    expect(await page.locator(".opt").filter({ hasText: "Skin Fade" }).count() === 0, "Lena zeigt Herren-Fade");
    await page.locator(".opt").filter({ hasText: "Balayage" }).click();
    await page.locator(".cal").waitFor();
    expect((await page.locator(".flow__kicker").textContent()).includes("3"), "springt nicht zu Schritt 3");
  });

  // neue Besucherin (eigene Adresse wie hinter einem Proxy), damit die Buchungssperre
  // der vorherigen Tests nicht greift
  const visitor = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { "x-forwarded-for": "203.0.113.7" } });
  const vpage = await visitor.newPage();
  watch(vpage, "desktop-2");
  await check("Nächste freie Termine: Leistung wechseln, Zeit antippen, buchen, Liste aktualisiert sich", async () => {
    const page = vpage;
    activePage = page;
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const nx = page.locator("#frei");
    await nx.scrollIntoViewIfNeeded();
    expect((await nx.locator(".nx__live").textContent()).includes("Live"), "Live-Hinweis fehlt");
    await nx.getByRole("button", { name: "Fade", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("#frei .nx__cap")?.textContent?.includes("Fade") && !document.querySelector("#frei .nx.is-loading"));
    expect((await nx.getByRole("button", { name: "Fade", exact: true }).getAttribute("aria-pressed")) === "true", "Chip nicht aktiv");
    expect(await nx.locator(".nx-day").count() >= 1, "keine Tage");
    // andere Leistung über die Auswahl
    await nx.locator("select").selectOption("rasur");
    await page.waitForFunction(() => document.querySelector("#frei .nx__cap")?.textContent?.includes("Nassrasur"));
    await nx.getByRole("button", { name: "Fade", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("#frei .nx__cap")?.textContent?.includes("Fade") && !document.querySelector("#frei .nx.is-loading"));
    const slot = nx.locator(".nx-slot").first();
    const label = await slot.getAttribute("aria-label");
    const time = (await slot.locator(".nx-slot__time").textContent()).trim();
    await slot.click();
    const dlg = page.locator("dialog.bk");
    await dlg.waitFor({ state: "visible" });
    expect((await dlg.locator(".flow__kicker").textContent()).includes("5"), "startet nicht bei Schritt 5");
    expect((await dlg.locator(".summary").textContent()).includes(`${time} Uhr`), "Uhrzeit nicht übernommen");
    await dlg.getByLabel("Vor- und Nachname").fill("Live Test");
    await dlg.getByLabel("E-Mail").fill("live@example.com");
    await dlg.getByLabel("Telefon").fill("0151 3333333");
    await dlg.getByLabel(/einverstanden/).check();
    await dlg.getByRole("button", { name: "Verbindlich buchen" }).click();
    await dlg.getByText("Dein Termin steht.").waitFor({ timeout: 10000 });
    await dlg.getByRole("button", { name: "Buchung schließen" }).click();
    // nach der Buchung aktualisiert sich die Liste von selbst
    await page.waitForFunction((old) => document.querySelector("#frei .nx-slot")?.getAttribute("aria-label") !== old, label, { timeout: 8000 });
    // „weitere Zeiten“ öffnet die Zeitauswahl des Tages
    await nx.locator(".nx-day__more").first().click();
    await dlg.waitFor({ state: "visible" });
    expect((await dlg.locator(".flow__kicker").textContent()).includes("4"), "„weitere Zeiten“ öffnet nicht Schritt 4");
    await dlg.locator(".slot").first().waitFor({ timeout: 10000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    const bad = await page.evaluate(async () => (await fetch("/api/availability/next?service=gibtsnicht")).status);
    expect(bad === 400, `ungültige Leistung: ${bad}`);
    await nx.screenshot({ path: path.join(outDir, "desktop-freie-termine.png") });
  });

  await check("Looks: Filter, Look buchen mit vorausgefüllter Anmerkung", async () => {
    const page = vpage;
    const lk = page.locator("#looks");
    await lk.scrollIntoViewIfNeeded();
    expect(await lk.locator(".look").count() === 12, "nicht 12 Looks");
    await lk.getByRole("button", { name: /^Kurz/ }).click();
    expect(await lk.locator(".look").count() === 4, "Filter Kurz ≠ 4");
    const lens = await lk.locator(".look__len").allTextContents();
    expect(lens.every((x) => x === "Kurz"), `falsche Längen: ${lens}`);
    await lk.getByRole("button", { name: /^Alle/ }).click();
    expect(await lk.locator(".look").count() === 12, "Alle ≠ 12");
    await lk.getByRole("link", { name: /Glossy Bob buchen/ }).click();
    const dlg = page.locator("dialog.bk");
    await dlg.waitFor({ state: "visible" });
    expect((await dlg.locator(".flow__kicker").textContent()).includes("3"), "Look startet nicht bei Schritt 3");
    await bookViaUi(page, {});
    expect((await dlg.locator(".summary").textContent()).includes("Mara"), "Person des Looks fehlt");
    expect((await dlg.locator("textarea").inputValue()) === "Wunsch-Look: Glossy Bob", "Anmerkung nicht vorausgefüllt");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    // ohne JavaScript: normale Links auf die Buchungsseite
    const href = await lk.getByRole("link", { name: /Glossy Bob buchen/ }).getAttribute("href");
    expect(href === "/termin?service=wsf-kurz&stylist=mara&look=glossy-bob", `Link ${href}`);
    const next = await page.evaluate(async () => (await (await fetch("/api/availability/next?service=fade&stylist=deniz")).json()).days[0]);
    await page.goto(`${BASE}/termin?service=fade&stylist=deniz&date=${next.date}&time=${next.slots[0].time}`, { waitUntil: "networkidle" });
    expect((await page.locator(".flow__kicker").textContent()).includes("5"), "Termin-Link öffnet nicht Schritt 5");
    await page.goto(BASE + "/termin?service=wsf-kurz&stylist=mara&look=glossy-bob&date=kaputt", { waitUntil: "networkidle" });
    expect((await page.locator(".flow__kicker").textContent()).includes("3"), "ungültiges Datum nicht ignoriert");
  });
  activePage = page;

  /* ---------------- Admin ---------------- */
  await check("Häufige Fragen: Fußzeilen-Link, eine Antwort offen, Tastatur", async () => {
    await page.goto(BASE + "/impressum", { waitUntil: "networkidle" });
    await page.locator(".site-foot a", { hasText: "Häufige Fragen" }).click();
    await page.waitForURL(/\/#fragen$/);
    const items = page.locator("#fragen details");
    expect(await items.count() === 8, `Anzahl ${await items.count()}`);
    const openCount = () => page.locator("#fragen details[open]").count();
    expect(await openCount() === 1 && await items.first().evaluate((d) => d.open), "erste Antwort nicht offen");
    await items.nth(2).locator("summary").click();
    expect(await openCount() === 1 && await items.nth(2).evaluate((d) => d.open), "es bleibt mehr als eine Antwort offen");
    expect((await items.nth(2).locator(".faq__a").innerText()).includes("24"), "Storno-Antwort ohne 24 Stunden");
    await items.nth(4).locator("summary").focus();
    await page.keyboard.press("Enter");
    expect(await items.nth(4).evaluate((d) => d.open), "Tastatur öffnet die Antwort nicht");
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.some((x) => x.includes('"FAQPage"')), "strukturierte Daten fehlen");
    await page.locator("#fragen").screenshot({ path: path.join(outDir, "desktop-fragen.png") });
  });

  await check("Admin: Anmeldung, Termine, Postausgang, Schließtag anlegen und löschen", async () => {
    await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
    await page.getByLabel("Passwort").fill("falsch");
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.getByText("Passwort ist falsch.").waitFor();
    await page.getByLabel("Passwort").fill(PASSWORD);
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.getByRole("button", { name: "Abmelden" }).waitFor({ timeout: 10000 });
    const cookie = (await desk.cookies()).find((c) => c.name === "faden_admin");
    expect(cookie?.httpOnly && cookie.sameSite === "Strict", "Cookie unsicher");
    // Termine der nächsten Wochen durchsuchen
    let found = false;
    for (let i = 0; i < 5 && !found; i++) {
      found = (await page.getByText("Doppel Test").count()) > 0;
      if (!found) {
        await page.getByRole("link", { name: "später →" }).click();
        await page.waitForLoadState("networkidle");
      }
    }
    expect(found, "Buchung nicht im Admin sichtbar");
    await page.screenshot({ path: path.join(outDir, "desktop-admin.png"), fullPage: true });
    await page.getByRole("link", { name: /Postausgang/ }).click();
    await page.getByText(/Terminbestätigung FADEN/).first().waitFor();
    expect(await page.getByText(/Termin storniert/).count() >= 1, "Storno-Mail fehlt");
    if (smtpPort) {
      await page.getByText("E-Mail-Versand aktiv").waitFor();
      expect(await page.locator(".admin-badge--sent").count() >= 4, "Mails nicht als gesendet markiert");
      expect(await page.locator(".admin-badge--failed").count() === 0, "fehlgeschlagene Mails");
      // HTML-Vorschau: nur mit Anmeldung
      const previewHref = await page.locator(".admin-mail", { hasText: "Bestätigung an alex@example.com" }).locator('a[href^="/admin/mail/"]').first().getAttribute("href");
      expect((await fetch(BASE + previewHref)).status === 401, "Vorschau ohne Anmeldung erreichbar");
      const preview = await desk.newPage();
      const pr = await preview.goto(BASE + previewHref);
      expect(pr.status() === 200 && (pr.headers()["content-security-policy"] ?? "").includes("sandbox"), "Vorschau ohne Sandbox");
      await preview.screenshot({ path: path.join(outDir, "mail-vorschau.png"), fullPage: true });
      await preview.close();
      // Test-Mail
      await page.getByLabel("Test-E-Mail senden an").fill("test@faden.test");
      await page.getByRole("button", { name: "Test senden" }).click();
      await page.getByText("Test-E-Mail an test@faden.test wurde verschickt.").waitFor({ timeout: 15000 });
      await waitForMail((x) => x.to.includes("test@faden.test"), "Test-Mail");
      await page.locator(".admin-mail").first().locator("summary").click();
      await page.screenshot({ path: path.join(outDir, "desktop-postausgang.png"), fullPage: true });
      await page.getByLabel("Test-E-Mail senden an").fill("kaputt");
      await page.getByRole("button", { name: "Test senden" }).click();
      // Browser-Validierung (type=email) verhindert das Absenden; kein zusätzlicher Versand
      await page.waitForTimeout(500);
      expect(mails.filter((x) => x.to.includes("kaputt")).length === 0, "ungültige Adresse verschickt");
    }

    await page.getByRole("link", { name: "Schließtage" }).click();
    await page.getByLabel("Bezeichnung (Deutsch)").waitFor();
    // ungültig: bis vor von
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    await page.getByLabel("Von", { exact: true }).fill(d(5));
    await page.getByLabel("Bis (optional)").fill(d(3));
    await page.getByLabel("Bezeichnung (Deutsch)").fill("E2E Fortbildung");
    await page.getByRole("button", { name: "Eintragen" }).click();
    await page.getByText("„Bis“ darf nicht vor „Von“ liegen.").waitFor();
    expect((await page.getByLabel("Bezeichnung (Deutsch)").inputValue()) === "E2E Fortbildung", "Eingaben gingen verloren");
    await page.getByLabel("Bis (optional)").fill(d(5));
    await page.getByRole("button", { name: "Eintragen" }).click();
    await page.locator(".admin-closure").filter({ hasText: "E2E Fortbildung" }).waitFor();
    // erscheint auf der Website unter „Besondere Tage“
    const pub = await (await fetch(BASE + "/")).text();
    expect(pub.includes("E2E Fortbildung"), "Schließtag nicht auf der Website");
    page.once("dialog", (dl) => dl.accept());
    await page.locator(".admin-closure").filter({ hasText: "E2E Fortbildung" }).getByRole("button", { name: "Löschen" }).click();
    await page.locator(".admin-closure").filter({ hasText: "E2E Fortbildung" }).waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Abmelden" }).click();
    await page.getByLabel("Passwort").waitFor();
  });

  /* ---------------- Tablet & Handy ---------------- */
  await check("Bewertung: nur nach dem Termin, erst nach Freigabe auf der Startseite", async () => {
    if (!DB_FILE) { console.log("    (übersprungen: fremder Server)"); return; }
    // Ein Termin, der gestern stattgefunden hat (über die Seite kann man nur in die Zukunft buchen)
    const y = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() - 86400000));
    const pastToken = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const sql = new DatabaseSync(DB_FILE);
    sql.exec("PRAGMA busy_timeout = 5000");
    sql.prepare(`INSERT INTO bookings (token, service_id, stylist_id, date, start_min, end_min, name, email, phone, note,
      price_cents, discount_cents, total_cents, lang, created_at) VALUES (?, 'wsf-kurz', 'lena', ?, 600, 645, 'Rita Testfrau', 'rita@example.com', '0151 9999999', '', 4900, 490, 4410, 'de', ?)`)
      .run(pastToken, y, new Date().toISOString());
    sql.close();

    await page.goto(`${BASE}/termin/${pastToken}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Wie war dein Termin?" }).waitFor();
    await page.getByRole("button", { name: "Bewertung abschicken" }).click();
    await page.getByText("Bitte wähle 1 bis 5 Sterne.").waitFor();
    await page.getByText("Bitte bestätige die Veröffentlichung.").waitFor();
    await page.getByLabel("4 Sterne").check({ force: true });
    await page.getByLabel(/optional/).fill("Ruhige Atmosphäre, Schnitt sitzt.");
    await page.getByLabel(/darf mit „Rita T.“/).check();
    await page.screenshot({ path: path.join(outDir, "desktop-bewertung-formular.png"), fullPage: true });
    await page.getByRole("button", { name: "Bewertung abschicken" }).click();
    await page.getByText("Danke für deine Bewertung!").waitFor({ timeout: 8000 });
    await page.getByText("sobald der Salon sie geprüft hat").waitFor();
    // ein zweites Mal geht nicht
    const again = await page.evaluate(async (tk) => (await fetch(`/api/bookings/${tk}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating: 5, consent: true }) })).status, pastToken);
    expect(again === 409, "zweite Bewertung nicht abgewiesen: " + again);
    // zu einem künftigen Termin nicht möglich
    const future = await page.evaluate(async (tk) => (await fetch(`/api/bookings/${tk}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating: 5, consent: true }) })).status, token);
    expect(future === 409 || future === 404, "Bewertung vor dem Termin möglich: " + future);

    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    expect(await page.locator("#bewertungen").count() === 0, "ungeprüfte Bewertung schon sichtbar");

    await page.goto(BASE + "/admin?tab=bewertungen", { waitUntil: "networkidle" });
    if (await page.getByLabel("Passwort").count()) {
      await page.getByLabel("Passwort").fill(PASSWORD);
      await page.getByRole("button", { name: "Anmelden" }).click();
      await page.getByRole("button", { name: "Abmelden" }).waitFor({ timeout: 10000 });
      await page.goto(BASE + "/admin?tab=bewertungen", { waitUntil: "networkidle" });
    }
    await page.getByText("Ruhige Atmosphäre, Schnitt sitzt.").waitFor();
    await page.getByRole("button", { name: "Freigeben" }).first().click();
    await page.getByRole("heading", { name: /Veröffentlicht \(1\)/ }).waitFor({ timeout: 8000 });

    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const sec = page.locator("#bewertungen");
    await sec.waitFor();
    const txt = await sec.innerText();
    expect(txt.includes("4,0") && txt.includes("Rita T.") && !txt.includes("Testfrau"), "Bewertung falsch angezeigt: " + txt.slice(0, 200));
    expect(txt.includes("Verifizierter Termin"), "Hinweis „verifiziert“ fehlt");
    await sec.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await sec.screenshot({ path: path.join(outDir, "desktop-bewertungen.png") });
  });

  for (const [label, opts] of [["tablet", { viewport: { width: 820, height: 1180 }, hasTouch: true }], ["handy", devices["iPhone 13"]], ["kleines Handy", devices["iPhone SE"]]]) {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    activePage = p;
    watch(p, label);
    await check(`${label}: kein Überlauf auf allen Seiten`, async () => {
      for (const url of ["/", "/en", "/termin", "/impressum", "/datenschutz", "/admin"]) {
        await p.goto(BASE + url, { waitUntil: "networkidle" });
        await noOverflow(p);
      }
      await p.goto(BASE + "/", { waitUntil: "networkidle" });
      await p.screenshot({ path: path.join(outDir, `${label}-start.png`) });
    });
    await check(`${label}: Menü öffnen, Link folgen, mit Escape schließen`, async () => {
      if (label === "tablet") {
        // auf Tablet-Breite (820px) gilt das mobile Menü ebenfalls
      }
      const toggle = p.locator(".nav-toggle");
      await toggle.click();
      expect((await toggle.getAttribute("aria-expanded")) === "true", "Menü nicht offen");
      await p.waitForTimeout(800);
      await p.locator("#site-nav").getByRole("link", { name: "Team" }).click();
      await p.waitForTimeout(800);
      expect((await toggle.getAttribute("aria-expanded")) === "false", "Menü bleibt nach Klick offen");
      await toggle.click();
      await p.keyboard.press("Escape");
      expect((await toggle.getAttribute("aria-expanded")) === "false", "Escape schließt nicht");
    });
    await check(`${label}: Buchung über Kopfzeilen-Knopf bis Formular`, async () => {
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.locator(".head-book").click();
      const dlg = p.locator("dialog.bk");
      await dlg.waitFor({ state: "visible" });
      await dlg.locator(".opt").filter({ hasText: /Waschen, Schneiden, Föhnen – kurz/ }).click();
      await bookViaUi(p, { stylistName: "Egal" });
      await dlg.getByLabel("Vor- und Nachname").waitFor();
      const box = await dlg.locator(".bk__panel").boundingBox();
      const vw = p.viewportSize().width;
      expect(box.width <= vw + 1, "Panel breiter als Bildschirm");
      await p.screenshot({ path: path.join(outDir, `${label}-buchung.png`) });
      await p.keyboard.press("Escape");
      await p.waitForTimeout(600);
      expect(!(await dlg.evaluate((d) => d.open)), "Escape schließt Panel nicht");
    });
    await check(`${label}: Buchungsleiste unten erscheint beim Scrollen und öffnet die Buchung`, async () => {
      await p.goto(BASE + "/", { waitUntil: "networkidle" });
      const bar = p.locator(".mbar");
      const shown = () => bar.evaluate((el) => el.classList.contains("is-visible"));
      expect(!(await shown()), "Leiste schon oben sichtbar");
      expect(await bar.getAttribute("inert") !== null, "versteckte Leiste ist bedienbar");
      await p.evaluate(() => document.getElementById("leistungen").scrollIntoView());
      await p.waitForFunction(() => document.querySelector(".mbar")?.classList.contains("is-visible"));
      // Kopfzeilen-Knopf blendet aus (Übergang 0,35 s), damit nur ein Buchen-Knopf sichtbar ist
      await p.locator(".head-book").waitFor({ state: "hidden", timeout: 3000 });
      expect((await p.locator(".mbar__call").getAttribute("href")).startsWith("tel:"), "Anruf-Link fehlt");
      await p.screenshot({ path: path.join(outDir, `${label}-leiste.png`) });
      await p.locator(".mbar__book").click();
      const dlg = p.locator("dialog.bk");
      await dlg.waitFor({ state: "visible" });
      await p.keyboard.press("Escape");
      await p.waitForTimeout(600);
      await p.evaluate(() => document.querySelector(".cta").scrollIntoView());
      await p.waitForFunction(() => !document.querySelector(".mbar")?.classList.contains("is-visible"));
      const progress = await p.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue("--progress")));
      expect(progress > 0.5, `Fortschrittslinie ${progress}`);
    });
    await ctx.close();
  }

  await check("keine Fehler in der Browser-Konsole", async () => {
    expect(consoleErrors.length === 0, consoleErrors.join(" | "));
  });
} finally {
  await browser.close();
  server?.kill();
  smtp?.close();
}

console.log(results.join("\n"));
console.log(problems.length ? `\n${problems.length} Problem(e).` : "\nAlle E2E-Prüfungen bestanden.");
process.exit(problems.length ? 1 : 0);
