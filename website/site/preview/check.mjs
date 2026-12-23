/**
 * Prüft die gebaute Vorschau (preview/dist/index.html) im Browser:
 *   node preview/build.mjs && NODE_PATH=$(npm root -g) node preview/check.mjs [ausgabe-ordner]
 * Die Datei wird unter einem Unterpfad ausgeliefert, wie später beim Teilen.
 */
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const dir = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(dir, "dist", "shots");
mkdirSync(out, { recursive: true });
const html = readFileSync(path.join(dir, "dist", "index.html"));
const server = createServer((req, res) => {
  if (req.url.split("?")[0] !== "/teilen/vorschau/") { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
}).listen(0);
const URL_ = `http://localhost:${server.address().port}/teilen/vorschau/`;

let failed = 0;
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
async function check(name, fn) {
  try { await fn(); console.log("✓ " + name); } catch (e) {
    failed++;
    const at = await page.evaluate(() => `${location.hash} · ${document.querySelector("h1")?.textContent}`).catch(() => "");
    console.log("✗ " + name + "\n    " + e.message.split("\n")[0] + (at ? `\n    Seite: ${at}` : ""));
  }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
const problems = [];
page.on("pageerror", (e) => problems.push(e.message));
page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
page.on("request", (r) => { if (!r.url().startsWith(URL_) && !r.url().startsWith("data:")) problems.push("fremde Anfrage: " + r.url()); });

let token = "";
await check("Startseite lädt mit eigener Schrift, freien Terminen und #start", async () => {
  await page.goto(URL_);
  await page.locator("h1").waitFor();
  await page.waitForFunction(() => document.fonts.check("40px Imbue"));
  expect(await page.evaluate(() => location.hash) === "#start", "Adresse ohne #start");
  await page.locator(".nx-slot").first().waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(out, "desktop.png") });
});

await check("Buchung über einen freien Termin bis zur Bestätigung", async () => {
  await page.locator("#frei").scrollIntoViewIfNeeded();
  // ein Termin mehr als 24 h voraus, damit er sich online stornieren lässt
  await page.locator(".nx-day").last().locator(".nx-slot").first().click();
  const dlg = page.locator("dialog.bk");
  await dlg.waitFor({ state: "visible" });
  await dlg.getByRole("button", { name: "Verbindlich buchen" }).waitFor();
  await dlg.getByRole("button", { name: "Verbindlich buchen" }).click();
  expect(await dlg.locator(".field__err").count() >= 3, "Pflichtfelder werden nicht geprüft");
  await dlg.getByLabel("Vor- und Nachname").fill("Alex Vorschau");
  await dlg.getByLabel("E-Mail").fill("alex@example.com");
  await dlg.getByLabel("Telefon").fill("0151 2345678");
  await dlg.getByLabel(/einverstanden/).check();
  expect((await dlg.locator(".summary .is-discount").textContent()).includes("−"), "Rabatt fehlt");
  await dlg.getByRole("button", { name: "Verbindlich buchen" }).click();
  await dlg.getByText("Dein Termin steht.").waitFor({ timeout: 5000 });
  expect((await dlg.innerText()).includes("nur in deinem Browser"), "Vorschau-Hinweis fehlt");
  await page.screenshot({ path: path.join(out, "buchung-fertig.png") });
  await dlg.getByRole("link", { name: "Termin ansehen" }).click();
  await page.waitForFunction(() => location.hash.startsWith("#buchung-"));
  await page.locator("h1", { hasText: "Dein Termin" }).waitFor();
  token = (await page.evaluate(() => location.hash)).replace("#buchung-", "");
  expect(/^[a-f0-9]{32}$/.test(token), "Adresse des Termins: " + token);
});

await check("Termin bleibt nach Neuladen erhalten, Zeit ist danach belegt", async () => {
  await page.reload();
  await page.locator("h1", { hasText: "Dein Termin" }).waitFor();
  expect((await page.locator(".ticket__status").textContent()) === "Bestätigt", "Status nicht bestätigt");
  const r = await page.evaluate(async () => {
    const b = JSON.parse(localStorage.getItem("faden-preview-bookings-v1"))[0];
    const hhmm = `${String(Math.floor(b.startMin / 60)).padStart(2, "0")}:${String(b.startMin % 60).padStart(2, "0")}`;
    const body = { service: b.serviceId, stylist: b.stylistId, date: b.date, time: hhmm, name: "Doppel Test", email: "d@example.com", phone: "0151 1111111", note: "", consent: true, lang: "de" };
    const res = await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.status;
  });
  expect(r === 409, "Doppelbuchung nicht abgewiesen: " + r);
});

await check("Stornieren mit Rückfrage", async () => {
  await page.getByRole("button", { name: "Termin stornieren" }).click();
  await page.getByRole("button", { name: "Ja, stornieren" }).click();
  await page.getByText("Storniert").first().waitFor({ timeout: 5000 });
  await page.reload();
  await page.getByText("Storniert").first().waitFor();
});

await check("Unterseiten, Abschnitts-Links, Zurück-Knopf und 404", async () => {
  await page.locator(".site-foot a", { hasText: "Impressum" }).click();
  await page.locator("h1", { hasText: "Impressum" }).waitFor({ timeout: 4000 });
  expect(await page.evaluate(() => location.hash) === "#impressum", "Adresse Impressum");
  expect(await page.evaluate(() => scrollY) === 0, "neue Seite beginnt nicht oben");
  await page.waitForTimeout(800); // Seitenübergang abwarten (währenddessen nimmt der Browser keine Klicks an)
  await page.locator(".site-nav a", { hasText: "Team" }).click({ force: true });
  await page.locator("#team").waitFor({ timeout: 4000 });
  await page.waitForTimeout(400);
  const top = await page.evaluate(() => document.getElementById("team").getBoundingClientRect().top);
  expect(Math.abs(top) < 200, "Abschnitt Team nicht angesprungen: " + top);
  await page.goBack();
  await page.locator("h1", { hasText: "Impressum" }).waitFor({ timeout: 4000 });
  await page.evaluate(() => { location.hash = "buchung-00000000000000000000000000000000"; });
  await page.waitForTimeout(1000);
  await page.getByText("Diesen Termin gibt es nicht.").waitFor({ timeout: 4000 });
});

await check("Link direkt auf einen Abschnitt (#zeiten) öffnet die Startseite dort", async () => {
  const p2 = await ctx.newPage();
  p2.on("pageerror", (e) => problems.push(e.message));
  await p2.goto(URL_ + "#zeiten");
  await p2.locator("#zeiten .hours__row").first().waitFor({ timeout: 5000 });
  await p2.waitForTimeout(600);
  const top = await p2.evaluate(() => document.getElementById("zeiten").getBoundingClientRect().top);
  expect(Math.abs(top) < 200, "nicht zum Abschnitt gesprungen: " + top);
  expect(await p2.locator("#zeiten .hours__row").count() === 7, "Öffnungszeiten fehlen");
  await p2.close();
});

await check("Bewertung zu einem vergangenen Termin abgeben", async () => {
  const tok = "ab".repeat(16);
  await page.evaluate((tk) => {
    const y = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() - 86400000));
    const list = JSON.parse(localStorage.getItem("faden-preview-bookings-v1") || "[]");
    list.push({ id: 99, token: tk, serviceId: "fade", stylistId: "deniz", date: y, startMin: 600, endMin: 640, name: "Rita Testfrau",
      email: "r@example.com", phone: "0151 1", note: "", priceCents: 3200, discountCents: 320, totalCents: 2880, lang: "de",
      status: "confirmed", createdAt: new Date().toISOString(), cancelledAt: null, cancelledBy: null });
    localStorage.setItem("faden-preview-bookings-v1", JSON.stringify(list));
    location.hash = "buchung-" + tk;
  }, tok);
  await page.getByRole("heading", { name: "Wie war dein Termin?" }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(800); // Seitenübergang abwarten
  await page.getByLabel("5 Sterne").check({ force: true });
  await page.getByLabel(/darf mit „Rita T.“/).check();
  await page.getByRole("button", { name: "Bewertung abschicken" }).click();
  await page.getByText("Danke für deine Bewertung!").waitFor({ timeout: 5000 });
  await page.evaluate(() => { location.hash = "start"; });
  await page.locator("#leistungen").waitFor();
  expect(await page.locator("#bewertungen").count() === 0, "ungeprüfte Bewertung sichtbar");
});

await check("Sprachwechsel nach Englisch und zurück", async () => {
  await page.evaluate(() => { location.hash = "start"; });
  await page.locator(".lang-btn").first().click();
  await page.waitForFunction(() => document.documentElement.lang === "en" && location.hash === "#en");
  expect((await page.locator("h1").innerText()).length > 3, "kein englischer Titel");
  await page.locator(".lang-btn").first().click();
  await page.waitForFunction(() => document.documentElement.lang === "de" && location.hash === "#start");
});

await check("Handy: Buchungsleiste, Menü, kein Überlauf", async () => {
  const m = await browser.newContext(devices["iPhone SE"]);
  const p = await m.newPage();
  p.on("pageerror", (e) => problems.push("handy: " + e.message));
  await p.goto(URL_);
  await p.locator("h1").waitFor();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(out, "handy.png") });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(!wide, "Seite breiter als das Handy");
  await p.evaluate(() => document.getElementById("leistungen").scrollIntoView());
  await p.waitForFunction(() => document.querySelector(".mbar")?.classList.contains("is-visible"));
  await p.screenshot({ path: path.join(out, "handy-leiste.png") });
  await p.locator(".mbar__book").click();
  await p.locator("dialog.bk").waitFor({ state: "visible" });
  await m.close();
});

await check("keine Fehler und keine Anfragen an fremde Server", async () => {
  expect(problems.length === 0, problems.join(" | "));
});

await browser.close();
server.close();
console.log(failed ? `\n${failed} Problem(e).` : "\nVorschau: alle Prüfungen bestanden.");
process.exit(failed ? 1 : 0);
