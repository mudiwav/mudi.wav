/**
 * Datenbank (SQLite, in Node.js eingebaut – keine zusätzliche Abhängigkeit).
 * Nur auf dem Server verwenden.
 */
import "server-only";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SEED_CLOSURES } from "./content";
import type { BusyBlock } from "./availability";
import type { Closure } from "./schedule";

export type Db = DatabaseSync;

const MIGRATIONS: string[] = [
  `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE bookings (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     token TEXT NOT NULL UNIQUE,
     service_id TEXT NOT NULL,
     stylist_id TEXT NOT NULL,
     date TEXT NOT NULL,
     start_min INTEGER NOT NULL,
     end_min INTEGER NOT NULL,
     name TEXT NOT NULL,
     email TEXT NOT NULL,
     phone TEXT NOT NULL,
     note TEXT NOT NULL DEFAULT '',
     price_cents INTEGER NOT NULL,
     discount_cents INTEGER NOT NULL,
     total_cents INTEGER NOT NULL,
     lang TEXT NOT NULL DEFAULT 'de',
     status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
     created_at TEXT NOT NULL,
     cancelled_at TEXT,
     cancelled_by TEXT
   );
   CREATE INDEX bookings_date ON bookings (date, status);
   CREATE TABLE closures (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     date_from TEXT NOT NULL,
     date_to TEXT NOT NULL,
     open TEXT,
     close TEXT,
     label_de TEXT NOT NULL,
     label_en TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL
   );
   CREATE TABLE outbox (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     to_addr TEXT NOT NULL,
     subject TEXT NOT NULL,
     body TEXT NOT NULL,
     booking_id INTEGER,
     created_at TEXT NOT NULL
   );`,
];

export function openDb(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]!);
      if (v === 0) seed(db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return db;
}

function seed(db: Db) {
  const ins = db.prepare("INSERT INTO closures (date_from, date_to, open, close, label_de, label_en, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const now = new Date().toISOString();
  for (const c of SEED_CLOSURES) ins.run(c.from, c.to, c.open, c.close, c.label.de, c.label.en, now);
}

const globalForDb = globalThis as unknown as { fadenDb?: Db };

/** Gemeinsame Verbindung (überlebt Hot-Reload im Entwicklungsmodus) */
export function getDb(): Db {
  if (!globalForDb.fadenDb) {
    const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "faden.db");
    globalForDb.fadenDb = openDb(file);
  }
  return globalForDb.fadenDb;
}

/** Führt fn in einer schreibenden Transaktion aus (verhindert Doppelbuchungen) */
export function transaction<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/* ---------- Einstellungen ---------- */
export function getSecret(db: Db, key = "session_secret"): string {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  if (row) return row.value;
  const value = randomBytes(32).toString("hex");
  db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)").run(key, value);
  return (db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string }).value;
}

/* ---------- Schließtage ---------- */
interface ClosureRow { id: number; date_from: string; date_to: string; open: string | null; close: string | null; label_de: string; label_en: string }
const toClosure = (r: ClosureRow): Closure => ({ id: r.id, from: r.date_from, to: r.date_to, open: r.open, close: r.close, labelDe: r.label_de, labelEn: r.label_en });

export function listClosures(db: Db): Closure[] {
  return (db.prepare("SELECT * FROM closures ORDER BY date_from, id").all() as unknown as ClosureRow[]).map(toClosure);
}

export function addClosure(db: Db, c: Omit<Closure, "id">): number {
  const r = db.prepare("INSERT INTO closures (date_from, date_to, open, close, label_de, label_en, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(c.from, c.to, c.open, c.close, c.labelDe, c.labelEn, new Date().toISOString());
  return Number(r.lastInsertRowid);
}

export function deleteClosure(db: Db, id: number): boolean {
  return db.prepare("DELETE FROM closures WHERE id = ?").run(id).changes > 0;
}

/* ---------- Buchungen ---------- */
export interface Booking {
  id: number;
  token: string;
  serviceId: string;
  stylistId: string;
  date: string;
  startMin: number;
  endMin: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  priceCents: number;
  discountCents: number;
  totalCents: number;
  lang: "de" | "en";
  status: "confirmed" | "cancelled";
  createdAt: string;
  cancelledAt: string | null;
  cancelledBy: string | null;
}

interface BookingRow {
  id: number; token: string; service_id: string; stylist_id: string; date: string; start_min: number; end_min: number;
  name: string; email: string; phone: string; note: string; price_cents: number; discount_cents: number; total_cents: number;
  lang: string; status: string; created_at: string; cancelled_at: string | null; cancelled_by: string | null;
}

const toBooking = (r: BookingRow): Booking => ({
  id: r.id, token: r.token, serviceId: r.service_id, stylistId: r.stylist_id, date: r.date, startMin: r.start_min, endMin: r.end_min,
  name: r.name, email: r.email, phone: r.phone, note: r.note, priceCents: r.price_cents, discountCents: r.discount_cents,
  totalCents: r.total_cents, lang: r.lang === "en" ? "en" : "de", status: r.status === "cancelled" ? "cancelled" : "confirmed",
  createdAt: r.created_at, cancelledAt: r.cancelled_at, cancelledBy: r.cancelled_by,
});

export function busyOn(db: Db, date: string): BusyBlock[] {
  return (db.prepare("SELECT stylist_id, start_min, end_min FROM bookings WHERE date = ? AND status = 'confirmed'").all(date) as unknown as
    Array<{ stylist_id: string; start_min: number; end_min: number }>).map((r) => ({ stylistId: r.stylist_id, startMin: r.start_min, endMin: r.end_min }));
}

/** Belegte Zeiten für einen Datumsbereich, gruppiert nach Tag */
export function busyBetween(db: Db, from: string, to: string): Map<string, BusyBlock[]> {
  const rows = db.prepare("SELECT date, stylist_id, start_min, end_min FROM bookings WHERE date BETWEEN ? AND ? AND status = 'confirmed'").all(from, to) as unknown as
    Array<{ date: string; stylist_id: string; start_min: number; end_min: number }>;
  const map = new Map<string, BusyBlock[]>();
  for (const r of rows) {
    const list = map.get(r.date) ?? [];
    list.push({ stylistId: r.stylist_id, startMin: r.start_min, endMin: r.end_min });
    map.set(r.date, list);
  }
  return map;
}

export type NewBooking = Omit<Booking, "id" | "token" | "status" | "createdAt" | "cancelledAt" | "cancelledBy">;

export function insertBooking(db: Db, b: NewBooking): Booking {
  const token = randomBytes(16).toString("hex");
  const r = db.prepare(`INSERT INTO bookings (token, service_id, stylist_id, date, start_min, end_min, name, email, phone, note,
      price_cents, discount_cents, total_cents, lang, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(token, b.serviceId, b.stylistId, b.date, b.startMin, b.endMin, b.name, b.email, b.phone, b.note,
      b.priceCents, b.discountCents, b.totalCents, b.lang, new Date().toISOString());
  return getBookingById(db, Number(r.lastInsertRowid))!;
}

export function getBookingById(db: Db, id: number): Booking | null {
  const r = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id) as BookingRow | undefined;
  return r ? toBooking(r) : null;
}

export function getBookingByToken(db: Db, token: string): Booking | null {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const r = db.prepare("SELECT * FROM bookings WHERE token = ?").get(token) as BookingRow | undefined;
  return r ? toBooking(r) : null;
}

export function markCancelled(db: Db, id: number, by: "customer" | "salon"): boolean {
  return db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ?, cancelled_by = ? WHERE id = ? AND status = 'confirmed'")
    .run(new Date().toISOString(), by, id).changes > 0;
}

export function listBookings(db: Db, from: string, to: string): Booking[] {
  return (db.prepare("SELECT * FROM bookings WHERE date BETWEEN ? AND ? ORDER BY date, start_min, id").all(from, to) as unknown as BookingRow[]).map(toBooking);
}

/* ---------- Postausgang ---------- */
export interface OutboxMail { id: number; to: string; subject: string; body: string; bookingId: number | null; createdAt: string }

export function addOutbox(db: Db, m: Omit<OutboxMail, "id" | "createdAt">) {
  db.prepare("INSERT INTO outbox (to_addr, subject, body, booking_id, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(m.to, m.subject, m.body, m.bookingId, new Date().toISOString());
}

export function listOutbox(db: Db, limit = 50): OutboxMail[] {
  return (db.prepare("SELECT * FROM outbox ORDER BY id DESC LIMIT ?").all(limit) as unknown as
    Array<{ id: number; to_addr: string; subject: string; body: string; booking_id: number | null; created_at: string }>)
    .map((r) => ({ id: r.id, to: r.to_addr, subject: r.subject, body: r.body, bookingId: r.booking_id, createdAt: r.created_at }));
}
