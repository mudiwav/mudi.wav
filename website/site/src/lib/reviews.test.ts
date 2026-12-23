import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./mailer", async (importOriginal) => ({ ...(await importOriginal<typeof import("./mailer")>()), kickMailer: vi.fn() }));

import { createBooking } from "./booking";
import { getReviewForBooking, listReviews, openDb, reviewStats, setReviewStatus, type Booking, type Db } from "./db";
import { authorName, parseReviewInput, reviewCheck, submitReview } from "./reviews";

const bookedAt = { key: "2027-02-15", minutes: 600 }; // Montag 10:00
let db: Db;
let booking: Booking;

beforeEach(() => {
  db = openDb(":memory:");
  const r = createBooking(db, {
    service: "fade", stylist: "deniz", date: "2027-02-16", time: "10:00",
    name: "Alex van Muster", email: "alex@example.com", phone: "0151 2345678", note: "", lang: "de",
  }, bookedAt);
  if (!r.ok) throw new Error("Buchung fehlgeschlagen");
  booking = r.booking; // Fade: 10:00–10:40
});

describe("Bewertungen", () => {
  it("zeigt nur Vorname und Initial", () => {
    expect(authorName("Alex van Muster")).toBe("Alex M.");
    expect(authorName("  jo  ")).toBe("jo");
    expect(authorName("Mara jansen")).toBe("Mara J.");
  });

  it("sind erst nach dem Ende des Termins und bis 60 Tage danach möglich", () => {
    expect(reviewCheck(booking, null, { key: "2027-02-16", minutes: 630 })).toBe("notYet"); // noch im Stuhl
    expect(reviewCheck(booking, null, { key: "2027-02-16", minutes: 640 })).toBe("ok");
    expect(reviewCheck(booking, null, { key: "2027-04-17", minutes: 640 })).toBe("ok"); // genau 60 Tage
    expect(reviewCheck(booking, null, { key: "2027-04-17", minutes: 641 })).toBe("expired");
    expect(reviewCheck({ ...booking, status: "cancelled" }, null, { key: "2027-02-17", minutes: 600 })).toBe("cancelled");
  });

  it("prüft Sterne, Einwilligung und Text", () => {
    expect(parseReviewInput({ rating: 0, consent: true }).ok).toBe(false);
    expect(parseReviewInput({ rating: 4.5, consent: true }).ok).toBe(false);
    expect(parseReviewInput({ rating: 5 }).ok).toBe(false);
    const ok = parseReviewInput({ rating: 5, consent: true, text: "  Super\u0000 Fade!\n\n\n\nDanke  " });
    expect(ok).toEqual({ ok: true, value: { rating: 5, text: "Super Fade!\n\nDanke" } });
    const long = parseReviewInput({ rating: 3, consent: true, text: "x".repeat(900) });
    expect(long.ok && long.value.text.length).toBe(600);
    expect(parseReviewInput({ rating: 5, consent: true, website: "spam.example" })).toMatchObject({ ok: false, spam: true });
  });

  it("gibt es je Termin nur einmal, erst nach Freigabe öffentlich", () => {
    const after = { key: "2027-02-17", minutes: 600 };
    expect(submitReview(db, booking.token, { rating: 2, text: "Zu kurz geworden." }, { key: "2027-02-16", minutes: 620 })).toEqual({ ok: false, code: "notYet" });
    const r = submitReview(db, booking.token, { rating: 2, text: "Zu kurz geworden." }, after);
    expect(r.ok && r.review).toMatchObject({ rating: 2, author: "Alex M.", serviceId: "fade", stylistId: "deniz", status: "pending" });
    expect(submitReview(db, booking.token, { rating: 5, text: "" }, after)).toEqual({ ok: false, code: "done" });
    expect(submitReview(db, "0".repeat(32), { rating: 5, text: "" }, after)).toEqual({ ok: false, code: "notFound" });

    expect(reviewStats(db)).toEqual({ count: 0, average: 0 });
    const id = getReviewForBooking(db, booking.id)!.id;
    expect(setReviewStatus(db, id, "approved")).toBe(true);
    expect(setReviewStatus(db, id, "approved")).toBe(false); // schon freigegeben
    expect(reviewStats(db)).toEqual({ count: 1, average: 2 });
    expect(listReviews(db, "approved")).toHaveLength(1);
    setReviewStatus(db, id, "hidden");
    expect(reviewStats(db).count).toBe(0);
  });
});
