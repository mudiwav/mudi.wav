import { describe, expect, it } from "vitest";
import { getService } from "./content";
import { dayState, freeSlots, nextOpenings, pickStylist, priceFor, skilledFor } from "./availability";
import { dayInfo, openStatus, upcomingSpecialDays, type Closure } from "./schedule";
import { addDays, berlinNow, easter, holidaysNRW, isDayKey } from "./time";
import { parseBookingInput, validateContact } from "./validation";
import { LOOKS, lookProblems } from "./looks";
import { switchLangPath, href, t } from "./i18n";

const closures: Closure[] = [
  { id: 1, from: "2026-12-24", to: "2026-12-24", open: "09:00", close: "13:00", labelDe: "Heiligabend", labelEn: "Christmas Eve" },
  { id: 2, from: "2026-12-28", to: "2027-01-02", open: null, close: null, labelDe: "Betriebsferien", labelEn: "Salon holidays" },
];
const fade = getService("fade")!;
const balayage = getService("balayage")!;

describe("Zeit & Feiertage", () => {
  it("berechnet Ostern korrekt", () => {
    expect(easter(2026)).toBe("2026-04-05");
    expect(easter(2027)).toBe("2027-03-28");
    expect(easter(2030)).toBe("2030-04-21");
  });
  it("kennt alle NRW-Feiertage 2027", () => {
    const h = holidaysNRW(2027);
    expect(h.get("2027-03-26")).toBe("karfreitag");
    expect(h.get("2027-05-06")).toBe("himmelfahrt");
    expect(h.get("2027-05-27")).toBe("fronleichnam");
    expect(h.get("2027-11-01")).toBe("allerheiligen");
    expect(h.size).toBe(11);
  });
  it("nutzt immer Krefelder Zeit (Sommer- und Winterzeit)", () => {
    expect(berlinNow(new Date("2026-12-23T23:30:00Z"))).toEqual({ key: "2026-12-24", minutes: 30 });
    expect(berlinNow(new Date("2027-07-01T22:15:00Z"))).toEqual({ key: "2027-07-02", minutes: 15 });
  });
  it("prüft Datumsangaben streng", () => {
    expect(isDayKey("2027-02-29")).toBe(false);
    expect(isDayKey("2028-02-29")).toBe(true);
    expect(isDayKey("27-1-1")).toBe(false);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("Öffnungszeiten", () => {
  it("unterscheidet Ruhetag, Feiertag, Sonderzeit und Ferien", () => {
    expect(dayInfo("2027-02-15", closures).type).toBe("rest"); // Montag
    expect(dayInfo("2027-02-18", closures).hours).toEqual(["10:00", "20:00"]); // Donnerstag lang
    expect(dayInfo("2026-12-25", closures).type).toBe("holiday");
    expect(dayInfo("2026-12-24", closures)).toMatchObject({ type: "special", hours: ["09:00", "13:00"] });
    // Ferien gehen vor Feiertag, damit der Zeitraum nicht geteilt wird
    expect(dayInfo("2027-01-01", closures).type).toBe("closure");
  });
  it("liefert den richtigen Status", () => {
    expect(openStatus({ key: "2027-02-16", minutes: 600 }, closures)).toMatchObject({ open: true, time: "19:00" });
    expect(openStatus({ key: "2027-02-15", minutes: 600 }, closures)).toMatchObject({ open: false, time: "09:00", inDays: 1 });
    expect(openStatus({ key: "2026-12-24", minutes: 840 }, closures)).toMatchObject({ open: false, nextKey: "2027-01-05" });
  });
  it("fasst Ferien zu einem Zeitraum zusammen", () => {
    const list = upcomingSpecialDays("2026-12-23", closures, "de");
    expect(list.map((d) => `${d.from}|${d.to}|${d.label}`)).toEqual([
      "2026-12-24|null|Heiligabend",
      "2026-12-25|null|1. Weihnachtstag",
      "2026-12-26|null|2. Weihnachtstag",
      "2026-12-28|2027-01-02|Betriebsferien",
    ]);
  });
});

describe("Verfügbarkeit", () => {
  const now = { key: "2027-02-15", minutes: 600 }; // Montag 10:00
  it("bietet nur passende Personen an", () => {
    expect(skilledFor(fade, "any").map((m) => m.id)).toEqual(["deniz", "mara"]);
    expect(skilledFor(balayage, "any").map((m) => m.id)).toEqual(["lena", "mara"]);
  });
  it("rechnet Slots im 15-Minuten-Raster innerhalb der Öffnungszeit", () => {
    const slots = freeSlots({ date: "2027-02-16", service: fade, choice: "deniz", closures, busy: [], now });
    expect(slots[0]?.time).toBe("09:00");
    expect(slots.at(-1)?.time).toBe("18:15"); // 18:15 + 40 Min. ≤ 19:00
    expect(slots).toHaveLength(38);
  });
  it("berücksichtigt bestehende Termine und Überschneidungen", () => {
    const busy = [{ stylistId: "deniz", startMin: 600, endMin: 640 }]; // 10:00–10:40
    const slots = freeSlots({ date: "2027-02-16", service: fade, choice: "deniz", closures, busy, now });
    const times = slots.map((s) => s.time);
    expect(times).not.toContain("09:30"); // würde bis 10:10 gehen
    expect(times).not.toContain("10:00");
    expect(times).toContain("09:15"); // endet 09:55
    expect(times).toContain("10:45");
  });
  it("bei „egal wer“ bleibt der Slot, solange jemand frei ist", () => {
    const busy = [{ stylistId: "deniz", startMin: 600, endMin: 640 }];
    const slot = freeSlots({ date: "2027-02-16", service: fade, choice: "any", closures, busy, now }).find((s) => s.time === "10:00");
    expect(slot?.stylists).toEqual(["mara"]);
  });
  it("respektiert Arbeitstage, Vorlauf und Buchungsfenster", () => {
    // Lena arbeitet mittwochs nicht
    expect(freeSlots({ date: "2027-02-17", service: balayage, choice: "lena", closures, busy: [], now })).toEqual([]);
    // heute: 2 Stunden Vorlauf
    const today = freeSlots({ date: "2027-02-16", service: fade, choice: "deniz", closures, busy: [], now: { key: "2027-02-16", minutes: 600 } });
    expect(today[0]?.time).toBe("12:00");
    // mehr als 56 Tage im Voraus
    expect(freeSlots({ date: addDays(now.key, 57), service: fade, choice: "any", closures, busy: [], now })).toEqual([]);
    // Balayage (150 Min.) passt an Heiligabend 09–13 nur bis 10:30
    const xmas = freeSlots({ date: "2026-12-24", service: balayage, choice: "any", closures, busy: [], now: { key: "2026-12-20", minutes: 0 } });
    expect(xmas.at(-1)?.time).toBe("10:30");
  });
  it("beschreibt Kalendertage", () => {
    expect(dayState({ date: "2027-02-15", service: fade, choice: "any", closures, busy: [], now }, "de")).toMatchObject({ ok: false, reason: "closed" });
    expect(dayState({ date: "2027-02-17", service: balayage, choice: "lena", closures, busy: [], now }, "de")).toMatchObject({ ok: false, reason: "off" });
    const full = [{ stylistId: "deniz", startMin: 0, endMin: 1440 }, { stylistId: "mara", startMin: 0, endMin: 1440 }];
    expect(dayState({ date: "2027-02-16", service: fade, choice: "any", closures, busy: full, now }, "de")).toMatchObject({ ok: false, reason: "full" });
  });
  it("verteilt „egal wer“ auf die am wenigsten ausgelastete Person", () => {
    expect(pickStylist(["deniz", "mara"], [{ stylistId: "deniz", startMin: 540, endMin: 600 }])).toBe("mara");
    expect(pickStylist(["deniz", "mara"], [])).toBe("deniz");
  });
  it("rechnet den Online-Rabatt in Cent", () => {
    expect(priceFor(fade)).toEqual({ priceCents: 3200, discountCents: 320, totalCents: 2880 });
    expect(priceFor(getService("rasur")!)).toEqual({ priceCents: 2600, discountCents: 260, totalCents: 2340 });
  });
});

describe("Nächste freie Termine", () => {
  it("überspringt Ruhetage und verteilt die Zeiten über den Tag", () => {
    // Sonntag 15.02.: So/Mo zu, Di 16.02. erster Tag
    const days = nextOpenings({ service: fade, choice: "any", closures, busyByDay: new Map(), now: { key: "2027-02-14", minutes: 600 }, lang: "de" });
    expect(days.map((d) => d.date)).toEqual(["2027-02-16", "2027-02-17", "2027-02-18", "2027-02-19"]);
    expect(days[0]!.slots.map((s) => s.time)).toEqual(["09:00", "10:30", "12:00"]);
    expect(days[0]!.total).toBe(38);
  });
  it("berücksichtigt Vorlauf, Belegung und wählt die freie Person", () => {
    const busy = new Map([["2027-02-16", [{ stylistId: "deniz", startMin: 720, endMin: 760 }]]]);
    // Dienstag 10:00 → frühestens 12:00 (2 h Vorlauf); Deniz ist 12:00–12:40 belegt → Mara
    const [today] = nextOpenings({ service: fade, choice: "any", closures, busyByDay: busy, now: { key: "2027-02-16", minutes: 600 }, lang: "de", days: 1 });
    expect(today!.slots[0]).toEqual({ time: "12:00", stylist: "mara" });
    const [only] = nextOpenings({ service: fade, choice: "deniz", closures, busyByDay: busy, now: { key: "2027-02-16", minutes: 600 }, lang: "de", days: 1 });
    expect(only!.slots[0]).toEqual({ time: "12:45", stylist: "deniz" });
  });
  it("kennzeichnet Sonderöffnungszeiten und lässt Schließtage aus", () => {
    const days = nextOpenings({ service: fade, choice: "any", closures, busyByDay: new Map(), now: { key: "2026-12-23", minutes: 1200 }, lang: "de", days: 2 });
    expect(days[0]).toMatchObject({ date: "2026-12-24", special: "Heiligabend 09:00–13:00" });
    expect(days[1]!.date).toBe("2027-01-05"); // 25./26.12. Feiertage, 28.12.–2.1. Betriebsferien
  });
});

describe("Looks", () => {
  it("zeigen auf echte Leistungen und Personen, die sie anbieten", () => {
    expect(lookProblems()).toEqual([]);
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
  });
});

describe("Eingabeprüfung", () => {
  const valid = { service: "fade", stylist: "deniz", date: "2027-02-16", time: "10:00", name: "Alex Muster", email: "alex@example.com", phone: "+49 151 2345678", note: "", consent: true, lang: "de" };
  it("akzeptiert gültige Daten und normalisiert sie", () => {
    const r = parseBookingInput({ ...valid, email: " Alex@Example.com ", note: "Hallo\u0007 Welt" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.email).toBe("alex@example.com");
      expect(r.value.note).toBe("Hallo Welt");
    }
  });
  it("meldet Fehler je Feld", () => {
    const r = parseBookingInput({ ...valid, name: "A", email: "kein-mail", phone: "abc", consent: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual({ name: "err.name", email: "err.email", phone: "err.phone", consent: "err.consent" });
  });
  it("lehnt unpassende Leistung/Person und ungültige Daten ab", () => {
    expect(parseBookingInput({ ...valid, stylist: "lena" }).ok).toBe(false); // Lena macht keine Fades
    expect(parseBookingInput({ ...valid, date: "2027-02-30" }).ok).toBe(false);
    expect(parseBookingInput({ ...valid, time: "25:00" }).ok).toBe(false);
  });
  it("erkennt Spam über das versteckte Feld", () => {
    const r = parseBookingInput({ ...valid, website: "http://spam" });
    expect(r.ok === false && r.spam).toBe(true);
  });
  it("prüft Telefonnummern", () => {
    expect(validateContact("Alex", "a@b.de", "02151 123456")).toEqual({});
    expect(validateContact("Alex", "a@b.de", "123")).toHaveProperty("phone");
  });
});

describe("Sprache", () => {
  it("wechselt Pfade zwischen DE und EN", () => {
    expect(switchLangPath("/", "en")).toBe("/en");
    expect(switchLangPath("/termin", "en")).toBe("/en/termin");
    expect(switchLangPath("/en/termin", "de")).toBe("/termin");
    expect(switchLangPath("/en", "de")).toBe("/");
    expect(href("en", "/impressum")).toBe("/en/impressum");
  });
  it("setzt Platzhalter ein", () => {
    expect(t("de", "status.open", { t: "19:00" })).toBe("Jetzt geöffnet · bis 19:00 Uhr");
    expect(t("en", "status.closed", { d: "tomorrow", t: "09:00" })).toBe("Closed · opens tomorrow at 09:00");
  });
});
