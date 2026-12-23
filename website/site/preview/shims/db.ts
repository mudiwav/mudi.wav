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
