import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Im Test nie wirklich verschicken: Hintergrund-Anstoß abschalten
vi.mock("./mailer", async (importOriginal) => ({ ...(await importOriginal<typeof import("./mailer")>()), kickMailer: vi.fn() }));

import { createBooking } from "./booking";
import { getMail, listOutbox, openDb, requeueMail, type Db } from "./db";
import { buildIcs, foldLine } from "./ics";
import { configWarnings, deliverDue, errorHint, mailConfig, RETRY_MINUTES } from "./mailer";
import { enqueueTestMail } from "./mail";
import { berlinToUtc } from "./time";
import type { BookingInput } from "./validation";

const ENV_KEYS = ["SMTP_HOST", "SMTP_PORT", "SMTP_TLS", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_NOTIFY", "MAIL_REPLY_TO", "SITE_URL"];
const saved: Record<string, string | undefined> = {};
beforeEach(() => { for (const k of ENV_KEYS) { saved[k] = process.env[k]; delete process.env[k]; } });
afterEach(() => { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

const now = { key: "2027-02-15", minutes: 600 };
const input: BookingInput = {
  service: "fade", stylist: "deniz", date: "2027-02-16", time: "10:00",
  name: "Alex <b>Muster</b>", email: "alex@example.com", phone: "0151 2345678", note: "", lang: "de",
};
const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv;
const smtpEnv = () => Object.assign(process.env, { SMTP_HOST: "smtp.example.com", MAIL_FROM: "FADEN <hallo@example.com>", SITE_URL: "https://faden.example" });

describe("Zeitumrechnung für Kalender", () => {
  it("rechnet Krefelder Zeit in UTC um (Winter- und Sommerzeit)", () => {
    expect(berlinToUtc("2027-02-16", 600).toISOString()).toBe("2027-02-16T09:00:00.000Z");
    expect(berlinToUtc("2027-07-02", 600).toISOString()).toBe("2027-07-02T08:00:00.000Z");
    expect(berlinToUtc("2027-03-28", 180).toISOString()).toBe("2027-03-28T01:00:00.000Z"); // Tag der Zeitumstellung
  });
});

describe("Kalender-Datei", () => {
  const base = { uid: "abc@faden", start: new Date("2027-02-16T09:00:00Z"), end: new Date("2027-02-16T09:40:00Z"), stamp: new Date("2027-02-15T09:00:00Z") };
  it("erzeugt gültiges iCalendar mit maskierten Texten", () => {
    const ics = buildIcs({ ...base, summary: "FADEN: Fade, kurz; mit Bart", location: "Samtgasse 7, Krefeld", description: "Zeile 1\nZeile 2" });
    expect(ics).toContain("METHOD:PUBLISH\r\n");
    expect(ics).toContain("DTSTART:20270216T090000Z\r\n");
    expect(ics).toContain("SUMMARY:FADEN: Fade\\, kurz\\; mit Bart\r\n");
    expect(ics).toContain("DESCRIPTION:Zeile 1\\nZeile 2\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("markiert Absagen und faltet lange Zeilen auf 75 Byte", () => {
    const ics = buildIcs({ ...base, summary: "x", location: "y", description: "ä".repeat(100), cancelled: true, sequence: 1 });
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("STATUS:CANCELLED");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(foldLine("a".repeat(80))).toBe(`${"a".repeat(75)}\r\n ${"a".repeat(5)}`);
  });
});

describe("SMTP-Einstellungen", () => {
  it("ist ohne Host oder Absender ausgeschaltet", () => {
    expect(mailConfig(env({}))).toBeNull();
    expect(mailConfig(env({ SMTP_HOST: "smtp.example.com" }))).toBeNull();
  });
  it("wählt sinnvolle Standards und verbietet unverschlüsselten Versand übers Netz", () => {
    expect(mailConfig(env({ SMTP_HOST: "smtp.example.com", MAIL_FROM: "a@b.de" }))).toMatchObject({ port: 587, tls: "starttls" });
    expect(mailConfig(env({ SMTP_HOST: "smtp.example.com", MAIL_FROM: "a@b.de", SMTP_PORT: "465" }))).toMatchObject({ port: 465, tls: "ssl" });
    expect(mailConfig(env({ SMTP_HOST: "smtp.example.com", MAIL_FROM: "a@b.de", SMTP_TLS: "none" }))?.tls).toBe("starttls");
    expect(mailConfig(env({ SMTP_HOST: "127.0.0.1", MAIL_FROM: "a@b.de", SMTP_TLS: "none", SMTP_PORT: "2525" }))).toMatchObject({ port: 2525, tls: "none" });
  });
});

describe("Gmail-Hilfen", () => {
  const gmail = { SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "465", SMTP_USER: "salon.demo@gmail.com", MAIL_FROM: "FADEN Krefeld <salon.demo@gmail.com>" };
  it("entfernt Leerzeichen aus dem App-Passwort und erkennt passende Einstellungen", () => {
    const c = mailConfig(env({ ...gmail, SMTP_PASS: "abcd efgh ijkl mnop" }))!;
    expect(c).toMatchObject({ pass: "abcdefghijklmnop", tls: "ssl", port: 465 });
    expect(configWarnings(c)).toEqual([]);
  });
  it("warnt bei fremdem Absender und falschem Passwort-Format", () => {
    const c = mailConfig(env({ ...gmail, SMTP_PASS: "MeinNormalesPasswort1", MAIL_FROM: "termine@faden.de" }))!;
    const w = configWarnings(c).join(" ");
    expect(w).toContain("MAIL_FROM sollte salon.demo@gmail.com");
    expect(w).toContain("16 Buchstaben");
  });
  it("übersetzt typische SMTP-Fehler in Hinweise", () => {
    expect(errorHint("Invalid login: 535-5.7.8 Username and Password not accepted")).toMatch(/App-Passwort/);
    expect(errorHint("getaddrinfo ENOTFOUND smtp.gmial.com")).toMatch(/SMTP_HOST/);
    expect(errorHint("Connection timeout")).toMatch(/SMTP_PORT/);
    expect(errorHint("ssl3_get_record:wrong version number")).toMatch(/SMTP_TLS/);
    expect(errorHint("alles gut?")).toBeNull();
  });
});

describe("Postausgang", () => {
  let db: Db;
  beforeEach(() => { db = openDb(":memory:"); });

  it("speichert ohne Mailserver nur (wird nicht verschickt)", () => {
    const r = createBooking(db, input, now);
    expect(r.ok).toBe(true);
    const mails = listOutbox(db);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ status: "stored", kind: "confirmation" });
  });

  it("legt mit Mailserver HTML, Text und Kalender an – Kundendaten maskiert, Kopie an den Salon", () => {
    smtpEnv();
    process.env.MAIL_NOTIFY = "team@example.com";
    const r = createBooking(db, input, now);
    if (!r.ok) throw new Error("Buchung fehlgeschlagen");
    const [notify, confirm] = listOutbox(db);
    expect(confirm).toMatchObject({ status: "pending", kind: "confirmation", to: "alex@example.com" });
    expect(confirm!.html).toContain("Alex &lt;b&gt;Muster&lt;/b&gt;");
    expect(confirm!.html).not.toContain("<b>Muster</b>");
    expect(confirm!.html).toContain(`https://faden.example/termin/${r.booking.token}`);
    expect(confirm!.body).toContain("28,80");
    expect(confirm!.ics).toContain("DTSTART:20270216T090000Z");
    expect(notify).toMatchObject({ to: "team@example.com", kind: "notify" });
    expect(notify!.subject).toMatch(/^Neue Buchung: Fade/);
  });

  it("verschickt fällige Mails, wiederholt bei Fehlern mit Pause und gibt nach 5 Versuchen auf", async () => {
    smtpEnv();
    createBooking(db, input, now);
    const id = listOutbox(db)[0]!.id;
    const sent: string[] = [];
    const t0 = Date.parse("2027-02-15T09:00:00Z");

    // Fehler → wartet 1 Minute
    const fail = async () => { throw new Error("535 Authentication failed for geheim123"); };
    process.env.SMTP_PASS = "geheim123";
    expect(await deliverDue(db, fail, mailConfig(), t0)).toEqual({ sent: 0, failed: 1 });
    let m = getMail(db, id)!;
    expect(m).toMatchObject({ status: "pending", attempts: 1, nextAttemptAt: new Date(t0 + 60_000).toISOString() });
    expect(m.lastError).toContain("***");
    expect(m.lastError).not.toContain("geheim123"); // Passwort nie im Fehlertext
    // vor Ablauf der Pause passiert nichts
    expect(await deliverDue(db, fail, null, t0 + 30_000)).toEqual({ sent: 0, failed: 0 });

    // weitere Fehlschläge bis zur Aufgabe
    let t = t0;
    for (const wait of RETRY_MINUTES) { t += wait * 60_000; await deliverDue(db, fail, null, t); }
    m = getMail(db, id)!;
    expect(m).toMatchObject({ status: "failed", attempts: 5 });

    // „Erneut senden“ aus dem Admin → klappt
    expect(requeueMail(db, id)).toBe(true);
    const ok = async (mail: { to: string }) => { sent.push(mail.to); };
    expect(await deliverDue(db, ok, null, Date.now())).toEqual({ sent: 1, failed: 0 });
    expect(getMail(db, id)).toMatchObject({ status: "sent", lastError: null });
    expect(sent).toEqual(["alex@example.com"]);
    // bereits gesendete Mails werden nicht doppelt verschickt
    expect(await deliverDue(db, ok, null, Date.now() + 3600_000)).toEqual({ sent: 0, failed: 0 });
  });

  it("gibt nach einem Absturz hängengebliebene Mails wieder frei", async () => {
    smtpEnv();
    const id = enqueueTestMail(db, "x@example.com");
    db.prepare("UPDATE outbox SET status = 'pending', next_attempt_at = ? WHERE id = ?").run(new Date(0).toISOString(), id);
    db.prepare("UPDATE outbox SET status = 'sending' WHERE id = ?").run(id); // „hängt“ seit 1970
    expect(await deliverDue(db, async () => {}, null)).toEqual({ sent: 1, failed: 0 });
  });
});
