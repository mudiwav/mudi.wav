/**
 * Buchen und Stornieren. Die Verfügbarkeit wird innerhalb einer schreibenden
 * Transaktion erneut geprüft, damit zwei gleichzeitige Anfragen nie denselben Platz bekommen.
 */
import "server-only";
import { BOOKING_RULES, getService } from "./content";
import { freeSlots, pickStylist, priceFor } from "./availability";
import { busyOn, getBookingByToken, insertBooking, listClosures, markCancelled, transaction, type Booking, type Db } from "./db";
import { sendCancellation, sendConfirmation } from "./mail";
import type { BookingInput } from "./validation";
import { diffDays, toMin, type Now } from "./time";

export type CreateResult = { ok: true; booking: Booking } | { ok: false; code: "taken" | "invalid" };

export function createBooking(db: Db, input: BookingInput, now: Now): CreateResult {
  const service = getService(input.service);
  if (!service) return { ok: false, code: "invalid" };
  return transaction(db, () => {
    const busy = busyOn(db, input.date);
    const slots = freeSlots({ date: input.date, service, choice: input.stylist, closures: listClosures(db), busy, now });
    const slot = slots.find((s) => s.time === input.time);
    if (!slot) return { ok: false, code: "taken" } as const;
    const stylistId = input.stylist === "any" ? pickStylist(slot.stylists, busy) : input.stylist;
    if (!stylistId || !slot.stylists.includes(stylistId)) return { ok: false, code: "taken" } as const;
    const start = toMin(input.time);
    const price = priceFor(service);
    const booking = insertBooking(db, {
      serviceId: service.id, stylistId, date: input.date, startMin: start, endMin: start + service.duration,
      name: input.name, email: input.email, phone: input.phone, note: input.note, lang: input.lang, ...price,
    });
    sendConfirmation(db, booking);
    return { ok: true, booking } as const;
  });
}

export type CancelCheck = "ok" | "cancelled" | "past" | "tooLate";

/** Darf die Kundin / der Kunde selbst stornieren? */
export function customerCancelCheck(b: Booking, now: Now): CancelCheck {
  if (b.status === "cancelled") return "cancelled";
  const minutesUntil = diffDays(now.key, b.date) * 1440 + b.startMin - now.minutes;
  if (minutesUntil <= 0) return "past";
  if (minutesUntil < BOOKING_RULES.cancelHours * 60) return "tooLate";
  return "ok";
}

export function cancelByCustomer(db: Db, token: string, now: Now): CancelCheck | "notFound" {
  const b = getBookingByToken(db, token);
  if (!b) return "notFound";
  const check = customerCancelCheck(b, now);
  if (check !== "ok") return check;
  transaction(db, () => {
    if (markCancelled(db, b.id, "customer")) sendCancellation(db, b, "customer");
  });
  return "ok";
}

export function cancelBySalon(db: Db, id: number, b: Booking): boolean {
  return transaction(db, () => {
    const done = markCancelled(db, id, "salon");
    if (done) sendCancellation(db, b, "salon");
    return done;
  });
}
