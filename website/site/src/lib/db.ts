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
  // 2: echter Versand – Status, Wiederholungen, HTML-Fassung und Kalender-Anhang
  `ALTER TABLE outbox ADD COLUMN kind TEXT NOT NULL DEFAULT 'info';
   ALTER TABLE outbox ADD COLUMN html TEXT;
   ALTER TABLE outbox ADD COLUMN ics TEXT;
   ALTER TABLE outbox ADD COLUMN status TEXT NOT NULL DEFAULT 'stored';
   ALTER TABLE outbox ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE outbox ADD COLUMN next_attempt_at TEXT;
   ALTER TABLE outbox ADD COLUMN sent_at TEXT;
   ALTER TABLE outbox ADD COLUMN last_error TEXT;
   CREATE INDEX outbox_due ON outbox (status, next_attempt_at);`,
  // 3: Bewertungen – nur zu einem echten, vergangenen Termin, erst nach Freigabe sichtbar
  `CREATE TABLE reviews (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings (id),
     rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
     text TEXT NOT NULL DEFAULT '',
     author TEXT NOT NULL,
     service_id TEXT NOT NULL,
     stylist_id TEXT NOT NULL,
     visit_date TEXT NOT NULL,
     lang TEXT NOT NULL DEFAULT 'de',
     status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden')),
     created_at TEXT NOT NULL,
     reviewed_at TEXT
   );
   CREATE INDEX reviews_status ON reviews (status, created_at);`,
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
/**
 * stored  = nur gespeichert (kein Mailserver eingerichtet)
 * pending = wartet auf Versand · sending = wird gerade gesendet
 * sent    = verschickt · failed = endgültig fehlgeschlagen
 */
export type MailStatus = "stored" | "pending" | "sending" | "sent" | "failed";
export type MailKind = "confirmation" | "cancellation" | "notify" | "test" | "info";

export interface OutboxMail {
  id: number;
  to: string;
  subject: string;
  body: string;
  html: string | null;
  ics: string | null;
  kind: MailKind;
  bookingId: number | null;
  status: MailStatus;
  attempts: number;
  nextAttemptAt: string | null;
  sentAt: string | null;
  lastError: string | null;
  createdAt: string;
}

interface OutboxRow {
  id: number; to_addr: string; subject: string; body: string; html: string | null; ics: string | null; kind: string;
  booking_id: number | null; status: string; attempts: number; next_attempt_at: string | null; sent_at: string | null;
  last_error: string | null; created_at: string;
}

const toMail = (r: OutboxRow): OutboxMail => ({
  id: r.id, to: r.to_addr, subject: r.subject, body: r.body, html: r.html, ics: r.ics, kind: r.kind as MailKind,
  bookingId: r.booking_id, status: r.status as MailStatus, attempts: r.attempts, nextAttemptAt: r.next_attempt_at,
  sentAt: r.sent_at, lastError: r.last_error, createdAt: r.created_at,
});

export interface NewMail {
  to: string;
  subject: string;
  body: string;
  html?: string | null;
  ics?: string | null;
  kind: MailKind;
  bookingId: number | null;
  status: "stored" | "pending";
}

export function addOutbox(db: Db, m: NewMail): number {
  const now = new Date().toISOString();
  const r = db.prepare(`INSERT INTO outbox (to_addr, subject, body, html, ics, kind, booking_id, status, next_attempt_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(m.to, m.subject, m.body, m.html ?? null, m.ics ?? null, m.kind, m.bookingId, m.status, m.status === "pending" ? now : null, now);
  return Number(r.lastInsertRowid);
}

export function getMail(db: Db, id: number): OutboxMail | null {
  const r = db.prepare("SELECT * FROM outbox WHERE id = ?").get(id) as OutboxRow | undefined;
  return r ? toMail(r) : null;
}

export function listOutbox(db: Db, limit = 50): OutboxMail[] {
  return (db.prepare("SELECT * FROM outbox ORDER BY id DESC LIMIT ?").all(limit) as unknown as OutboxRow[]).map(toMail);
}

export function countOutbox(db: Db): Record<MailStatus, number> {
  const out: Record<MailStatus, number> = { stored: 0, pending: 0, sending: 0, sent: 0, failed: 0 };
  for (const r of db.prepare("SELECT status, COUNT(*) AS n FROM outbox GROUP BY status").all() as Array<{ status: MailStatus; n: number }>) out[r.status] = r.n;
  return out;
}

/** Fällige Mails (IDs) – noch nicht reserviert */
export function dueMailIds(db: Db, nowIso: string, limit = 20): number[] {
  return (db.prepare("SELECT id FROM outbox WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id LIMIT ?").all(nowIso, limit) as Array<{ id: number }>).map((r) => r.id);
}

/** Reserviert eine Mail für den Versand; false, wenn ein anderer Durchlauf schneller war */
export function claimMail(db: Db, id: number, leaseUntilIso: string): boolean {
  return db.prepare("UPDATE outbox SET status = 'sending', attempts = attempts + 1, next_attempt_at = ? WHERE id = ? AND status = 'pending'")
    .run(leaseUntilIso, id).changes > 0;
}

export function markMailSent(db: Db, id: number) {
  db.prepare("UPDATE outbox SET status = 'sent', sent_at = ?, next_attempt_at = NULL, last_error = NULL WHERE id = ?").run(new Date().toISOString(), id);
}

/** Fehlschlag: erneut versuchen (retryAtIso) oder endgültig aufgeben (null) */
export function markMailFailed(db: Db, id: number, error: string, retryAtIso: string | null) {
  db.prepare("UPDATE outbox SET status = ?, next_attempt_at = ?, last_error = ? WHERE id = ?")
    .run(retryAtIso ? "pending" : "failed", retryAtIso, error.slice(0, 500), id);
}

/** Mails, deren Versand abgebrochen ist (z. B. Neustart), wieder freigeben */
export function releaseStuckMails(db: Db, nowIso: string): number {
  return Number(db.prepare("UPDATE outbox SET status = 'pending' WHERE status = 'sending' AND next_attempt_at < ?").run(nowIso).changes);
}

/** Gespeicherte oder fehlgeschlagene Mail erneut in die Warteschlange stellen */
export function requeueMail(db: Db, id: number): boolean {
  return db.prepare("UPDATE outbox SET status = 'pending', attempts = 0, next_attempt_at = ?, last_error = NULL WHERE id = ? AND status IN ('stored', 'failed')")
    .run(new Date().toISOString(), id).changes > 0;
}

/* ---------- Bewertungen ---------- */
export type ReviewStatus = "pending" | "approved" | "hidden";

export interface Review {
  id: number;
  bookingId: number;
  rating: number;
  text: string;
  author: string;
  serviceId: string;
  stylistId: string;
  visitDate: string;
  lang: "de" | "en";
  status: ReviewStatus;
  createdAt: string;
  reviewedAt: string | null;
}

interface ReviewRow {
  id: number; booking_id: number; rating: number; text: string; author: string; service_id: string; stylist_id: string;
  visit_date: string; lang: string; status: string; created_at: string; reviewed_at: string | null;
}

const toReview = (r: ReviewRow): Review => ({
  id: r.id, bookingId: r.booking_id, rating: r.rating, text: r.text, author: r.author, serviceId: r.service_id,
  stylistId: r.stylist_id, visitDate: r.visit_date, lang: r.lang === "en" ? "en" : "de",
  status: r.status === "approved" ? "approved" : r.status === "hidden" ? "hidden" : "pending",
  createdAt: r.created_at, reviewedAt: r.reviewed_at,
});

export type NewReview = Pick<Review, "bookingId" | "rating" | "text" | "author" | "serviceId" | "stylistId" | "visitDate" | "lang">;

export function insertReview(db: Db, r: NewReview): Review {
  const res = db.prepare(`INSERT INTO reviews (booking_id, rating, text, author, service_id, stylist_id, visit_date, lang, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(r.bookingId, r.rating, r.text, r.author, r.serviceId, r.stylistId, r.visitDate, r.lang, new Date().toISOString());
  return toReview(db.prepare("SELECT * FROM reviews WHERE id = ?").get(Number(res.lastInsertRowid)) as unknown as ReviewRow);
}

export function getReviewForBooking(db: Db, bookingId: number): Review | null {
  const r = db.prepare("SELECT * FROM reviews WHERE booking_id = ?").get(bookingId) as ReviewRow | undefined;
  return r ? toReview(r) : null;
}

/** Neueste zuerst; ohne Status alle */
export function listReviews(db: Db, status?: ReviewStatus, limit = 200): Review[] {
  const rows = status
    ? db.prepare("SELECT * FROM reviews WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT ?").all(status, limit)
    : db.prepare("SELECT * FROM reviews ORDER BY created_at DESC, id DESC LIMIT ?").all(limit);
  return (rows as unknown as ReviewRow[]).map(toReview);
}

export function setReviewStatus(db: Db, id: number, status: ReviewStatus): boolean {
  return db.prepare("UPDATE reviews SET status = ?, reviewed_at = ? WHERE id = ? AND status != ?")
    .run(status, new Date().toISOString(), id, status).changes > 0;
}

/** Durchschnitt und Anzahl aller freigegebenen Bewertungen */
export function reviewStats(db: Db): { count: number; average: number } {
  const r = db.prepare("SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE status = 'approved'").get() as { n: number; avg: number | null };
  return { count: Number(r.n), average: r.avg ?? 0 };
}
