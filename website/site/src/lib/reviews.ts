/**
 * Bewertungen: nur über den geheimen Termin-Link, nur nach einem echten Termin,
 * je Termin einmal. Sichtbar erst, wenn der Salon sie freigibt.
 */
import "server-only";
import { getBookingByToken, getReviewForBooking, insertReview, transaction, type Booking, type Db, type Review } from "./db";
import { clean } from "./validation";
import { diffDays, type Now } from "./time";

/** So viele Tage nach dem Termin kann man noch bewerten */
export const REVIEW_DAYS = 60;
export const REVIEW_MAX = 600;

export type ReviewCheck = "ok" | "notYet" | "cancelled" | "expired" | "done";

/** Darf zu diesem Termin (noch) bewertet werden? Erst wenn der Termin vorbei ist. */
export function reviewCheck(b: Booking, existing: Review | null, now: Now): ReviewCheck {
  if (existing) return "done";
  if (b.status === "cancelled") return "cancelled";
  const minutesSinceEnd = diffDays(b.date, now.key) * 1440 + now.minutes - b.endMin;
  if (minutesSinceEnd < 0) return "notYet";
  if (minutesSinceEnd > REVIEW_DAYS * 1440) return "expired";
  return "ok";
}

/** Öffentlicher Name: Vorname und Initial des Nachnamens („Alex V.“) */
export function authorName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "–";
  const first = parts[0]!.slice(0, 30);
  const last = parts.length > 1 ? parts[parts.length - 1]! : "";
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
}

export interface ReviewInput { rating: number; text: string }

export function parseReviewInput(body: unknown): { ok: true; value: ReviewInput } | { ok: false; spam?: boolean; errors: { rating?: true; consent?: true } } {
  if (!body || typeof body !== "object") return { ok: false, errors: { rating: true } };
  const b = body as Record<string, unknown>;
  if (typeof b.website === "string" && b.website.trim() !== "") return { ok: false, spam: true, errors: {} };
  const rating = typeof b.rating === "number" && Number.isInteger(b.rating) && b.rating >= 1 && b.rating <= 5 ? b.rating : 0;
  const errors: { rating?: true; consent?: true } = {};
  if (!rating) errors.rating = true;
  if (b.consent !== true) errors.consent = true;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { rating, text: clean(b.text, REVIEW_MAX, true).replace(/\n{3,}/g, "\n\n") } };
}

export type SubmitResult = { ok: true; review: Review } | { ok: false; code: "notFound" | Exclude<ReviewCheck, "ok"> };

export function submitReview(db: Db, token: string, input: ReviewInput, now: Now): SubmitResult {
  return transaction(db, () => {
    const b = getBookingByToken(db, token);
    if (!b) return { ok: false, code: "notFound" } as const;
    const check = reviewCheck(b, getReviewForBooking(db, b.id), now);
    if (check !== "ok") return { ok: false, code: check } as const;
    const review = insertReview(db, {
      bookingId: b.id, rating: input.rating, text: input.text, author: authorName(b.name),
      serviceId: b.serviceId, stylistId: b.stylistId, visitDate: b.date, lang: b.lang,
    });
    return { ok: true, review } as const;
  });
}
