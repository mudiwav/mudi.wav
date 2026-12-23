/**
 * Vorschau-Speicher statt SQLite: Buchungen liegen im localStorage dieses Browsers.
 * Gleiche Funktionen wie src/lib/db.ts, damit Buchen und Stornieren den echten Code nutzen.
 */
import type { BusyBlock } from "@/lib/availability";

export type Db = { bookings: Booking[] };
export interface Closure { id: number; date: string; note: string }

export interface Booking {
  id: number; token: string; serviceId: string; stylistId: string; date: string; startMin: number; endMin: number;
  name: string; email: string; phone: string; note: string; priceCents: number; discountCents: number; totalCents: number;
  lang: "de" | "en"; status: "confirmed" | "cancelled"; createdAt: string; cancelledAt: string | null; cancelledBy: string | null;
}
export type NewBooking = Omit<Booking, "id" | "token" | "status" | "createdAt" | "cancelledAt" | "cancelledBy">;

const KEY = "faden-preview-bookings-v1";
let memory: Db | null = null; // Ersatz, falls der Browser keinen Speicher erlaubt

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return { bookings: Array.isArray(list) ? list.filter((b) => b && typeof b.token === "string") : [] };
  } catch {
    return memory ?? { bookings: [] };
  }
}

function save(db: Db) {
  memory = db;
  try { localStorage.setItem(KEY, JSON.stringify(db.bookings)); } catch { /* privates Fenster: nur im Arbeitsspeicher */ }
}

/** Immer der aktuelle Stand – auch wenn in einem anderen Tab gebucht wurde */
export function getDb(): Db {
  return load();
}

// Der Browser arbeitet einen Klick nach dem anderen ab: keine Überschneidung möglich
export function transaction<T>(...[, fn]: [Db, () => T]): T {
  return fn();
}

// Schließtage pflegt nur der Admin-Bereich, den es in der Vorschau nicht gibt
export const listClosures = (...[]: [Db]): Closure[] => [];

const busy = (b: Booking): BusyBlock => ({ stylistId: b.stylistId, startMin: b.startMin, endMin: b.endMin });

export function busyOn(db: Db, date: string): BusyBlock[] {
  return db.bookings.filter((b) => b.date === date && b.status === "confirmed").map(busy);
}

export function busyBetween(db: Db, from: string, to: string): Map<string, BusyBlock[]> {
  const map = new Map<string, BusyBlock[]>();
  for (const b of db.bookings) {
    if (b.status !== "confirmed" || b.date < from || b.date > to) continue;
    map.set(b.date, [...(map.get(b.date) ?? []), busy(b)]);
  }
  return map;
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function insertBooking(db: Db, b: NewBooking): Booking {
  const booking: Booking = {
    ...b, id: db.bookings.reduce((m, x) => Math.max(m, x.id), 0) + 1, token: newToken(), status: "confirmed",
    createdAt: new Date().toISOString(), cancelledAt: null, cancelledBy: null,
  };
  db.bookings.push(booking);
  save(db);
  return booking;
}

export function getBookingByToken(db: Db, token: string): Booking | null {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  return db.bookings.find((b) => b.token === token) ?? null;
}

export function markCancelled(db: Db, id: number, by: "customer" | "salon"): boolean {
  const b = db.bookings.find((x) => x.id === id && x.status === "confirmed");
  if (!b) return false;
  Object.assign(b, { status: "cancelled", cancelledAt: new Date().toISOString(), cancelledBy: by });
  save(db);
  return true;
}

/* ---------- Bewertungen ----------
 * In der Vorschau gibt es keinen Admin-Bereich zum Freigeben: Bewertungen bleiben
 * „wartet auf Freigabe“, der Bereich auf der Startseite erscheint deshalb nicht. */
export type ReviewStatus = "pending" | "approved" | "hidden";
export interface Review {
  id: number; bookingId: number; rating: number; text: string; author: string; serviceId: string; stylistId: string;
  visitDate: string; lang: "de" | "en"; status: ReviewStatus; createdAt: string; reviewedAt: string | null;
}
export type NewReview = Pick<Review, "bookingId" | "rating" | "text" | "author" | "serviceId" | "stylistId" | "visitDate" | "lang">;

const RKEY = "faden-preview-reviews-v1";
let reviewMemory: Review[] = [];
function loadReviews(): Review[] {
  try { const r = JSON.parse(localStorage.getItem(RKEY) ?? "[]"); return Array.isArray(r) ? r : []; } catch { return reviewMemory; }
}
function saveReviews(list: Review[]) {
  reviewMemory = list;
  try { localStorage.setItem(RKEY, JSON.stringify(list)); } catch { /* nur im Arbeitsspeicher */ }
}

export function insertReview(...[, r]: [Db, NewReview]): Review {
  const list = loadReviews();
  const review: Review = { ...r, id: list.reduce((m, x) => Math.max(m, x.id), 0) + 1, status: "pending", createdAt: new Date().toISOString(), reviewedAt: null };
  saveReviews([...list, review]);
  return review;
}
export const getReviewForBooking = (...[, bookingId]: [Db, number]) => loadReviews().find((r) => r.bookingId === bookingId) ?? null;
export const listReviews = (...[, status, limit = 200]: [Db, ReviewStatus?, number?]) =>
  loadReviews().filter((r) => !status || r.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
export function reviewStats(...[]: [Db]) {
  const ok = loadReviews().filter((r) => r.status === "approved");
  return { count: ok.length, average: ok.length ? ok.reduce((s, r) => s + r.rating, 0) / ok.length : 0 };
}
