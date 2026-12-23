import { beforeEach, describe, expect, it, vi } from "vitest";

// Im Test nie wirklich verschicken
vi.mock("./mailer", async (importOriginal) => ({ ...(await importOriginal<typeof import("./mailer")>()), kickMailer: vi.fn() }));

import { cancelByCustomer, cancelBySalon, createBooking } from "./booking";
import { addClosure, getBookingByToken, listOutbox, openDb, type Db } from "./db";
import type { BookingInput } from "./validation";

const now = { key: "2027-02-15", minutes: 600 }; // Montag 10:00
const base: BookingInput = {
  service: "fade", stylist: "any", date: "2027-02-16", time: "10:00",
  name: "Alex Muster", email: "alex@example.com", phone: "0151 2345678", note: "", lang: "de",
};

let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
});

describe("Buchung", () => {
  it("legt Startwerte für Schließtage an", () => {
    const n = (db.prepare("SELECT COUNT(*) AS n FROM closures").get() as { n: number }).n;
    expect(n).toBe(3);
  });

  it("speichert eine Buchung mit Rabatt und schreibt eine Bestätigung", () => {
    const r = createBooking(db, base, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking).toMatchObject({ stylistId: "deniz", startMin: 600, endMin: 640, totalCents: 2880, status: "confirmed" });
    expect(r.booking.token).toMatch(/^[a-f0-9]{32}$/);
    const mail = listOutbox(db)[0]!;
    expect(mail.to).toBe("alex@example.com");
    expect(mail.body).toContain(`/termin/${r.booking.token}`);
    expect(mail.body).toContain("28,80");
  });

  it("verhindert Doppelbuchungen und verteilt „egal wer“", () => {
    const a = createBooking(db, base, now);
    const b = createBooking(db, base, now);
    const c = createBooking(db, base, now);
    expect(a.ok && a.booking.stylistId).toBe("deniz");
    expect(b.ok && b.booking.stylistId).toBe("mara");
    expect(c).toEqual({ ok: false, code: "taken" });
    // gezielt Deniz: belegt
    expect(createBooking(db, { ...base, stylist: "deniz", time: "10:15" }, now)).toEqual({ ok: false, code: "taken" });
  });

  it("lehnt Zeiten außerhalb der Öffnungszeit oder an Schließtagen ab", () => {
    expect(createBooking(db, { ...base, time: "18:30" }, now)).toEqual({ ok: false, code: "taken" }); // 18:30 + 40 > 19:00
    expect(createBooking(db, { ...base, date: "2027-02-15" }, now)).toEqual({ ok: false, code: "taken" }); // Montag
    addClosure(db, { from: "2027-02-16", to: "2027-02-16", open: null, close: null, labelDe: "Fortbildung", labelEn: "Training" });
    expect(createBooking(db, base, now)).toEqual({ ok: false, code: "taken" });
  });

  it("Kund:innen stornieren bis 24 Stunden vorher, danach nicht mehr", () => {
    const r = createBooking(db, base, now);
    if (!r.ok) throw new Error("Buchung fehlgeschlagen");
    expect(cancelByCustomer(db, r.booking.token, { key: "2027-02-15", minutes: 11 * 60 })).toBe("tooLate");
    expect(cancelByCustomer(db, r.booking.token, now)).toBe("ok");
    expect(getBookingByToken(db, r.booking.token)?.status).toBe("cancelled");
    expect(cancelByCustomer(db, r.booking.token, now)).toBe("cancelled");
    expect(cancelByCustomer(db, "0".repeat(32), now)).toBe("notFound");
    // Platz ist wieder frei
    expect(createBooking(db, base, now).ok).toBe(true);
  });

  it("der Salon kann absagen und informiert per Mail", () => {
    const r = createBooking(db, base, now);
    if (!r.ok) throw new Error("Buchung fehlgeschlagen");
    expect(cancelBySalon(db, r.booking.id, r.booking)).toBe(true);
    expect(cancelBySalon(db, r.booking.id, r.booking)).toBe(false);
    expect(listOutbox(db)[0]?.subject).toMatch(/^Termin storniert/);
  });
});
