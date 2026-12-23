"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { checkPassword, endSession, isAdmin, startSession, adminPassword } from "@/lib/auth";
import { cancelBySalon } from "@/lib/booking";
import { addClosure, deleteClosure, getBookingById, getDb, requeueMail, setReviewStatus, type ReviewStatus } from "@/lib/db";
import { enqueueTestMail } from "@/lib/mail";
import { deliverDue, deliverNow, errorHint, mailConfig, smtpSender } from "@/lib/mailer";
import { EMAIL_RE } from "@/lib/validation";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { diffDays, isDayKey, isHHMM, toMin } from "@/lib/time";

export type FormState = { error?: string; ok?: string } | undefined;

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  if (!adminPassword()) return { error: "Kein Admin-Passwort gesetzt. Bitte ADMIN_PASSWORD (mind. 8 Zeichen) konfigurieren." };
  const ip = clientIp(await headers());
  if (!rateLimit(`login:${ip}`, 8, 15 * 60_000)) return { error: "Zu viele Versuche. Bitte in 15 Minuten erneut probieren." };
  const pw = String(form.get("password") ?? "");
  if (!checkPassword(pw)) return { error: "Passwort ist falsch." };
  await startSession();
  revalidatePath("/admin");
  return { ok: "1" };
}

export async function logout() {
  await endSession();
  revalidatePath("/admin");
}

export async function cancelBooking(form: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(form.get("id"));
  const db = getDb();
  const b = Number.isInteger(id) ? getBookingById(db, id) : null;
  if (b && b.status === "confirmed") cancelBySalon(db, id, b);
  revalidatePath("/admin");
}

export async function createClosure(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Bitte neu anmelden." };
  const from = String(form.get("from") ?? "");
  const to = String(form.get("to") ?? "") || from;
  const allDay = form.get("allDay") === "on";
  const open = allDay ? null : String(form.get("open") ?? "");
  const close = allDay ? null : String(form.get("close") ?? "");
  const labelDe = String(form.get("labelDe") ?? "").trim().slice(0, 60);
  const labelEn = String(form.get("labelEn") ?? "").trim().slice(0, 60) || labelDe;

  if (!isDayKey(from) || !isDayKey(to)) return { error: "Bitte gültige Daten wählen." };
  const span = diffDays(from, to);
  if (span < 0) return { error: "„Bis“ darf nicht vor „Von“ liegen." };
  if (span > 366) return { error: "Höchstens ein Jahr am Stück." };
  if (!allDay) {
    if (!isHHMM(open) || !isHHMM(close) || toMin(open) >= toMin(close)) return { error: "Bitte gültige Öffnungszeiten angeben (von < bis)." };
  }
  if (labelDe.length < 2) return { error: "Bitte eine Bezeichnung angeben (z. B. Betriebsferien)." };

  addClosure(getDb(), { from, to, open, close, labelDe, labelEn });
  revalidatePath("/admin");
  return { ok: "Gespeichert." };
}

export async function removeClosure(form: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(form.get("id"));
  if (Number.isInteger(id)) deleteClosure(getDb(), id);
  revalidatePath("/admin");
}

/* ---------- E-Mail ---------- */
export async function sendTestMail(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Bitte neu anmelden." };
  if (!mailConfig()) return { error: "Kein Mailserver eingerichtet (SMTP_HOST und MAIL_FROM fehlen)." };
  const to = String(form.get("to") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(to) || to.length > 120) return { error: "Bitte eine gültige E-Mail-Adresse angeben." };
  const db = getDb();
  const result = await deliverNow(db, enqueueTestMail(db, to));
  revalidatePath("/admin");
  if (result.ok) return { ok: `Test-E-Mail an ${to} wurde verschickt.` };
  const hint = errorHint(result.error ?? null);
  return { error: `Versand fehlgeschlagen: ${result.error}${hint ? ` – ${hint}` : ""}` };
}

export async function resendMail(form: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(form.get("id"));
  const db = getDb();
  if (Number.isInteger(id) && mailConfig() && requeueMail(db, id)) await deliverNow(db, id);
  revalidatePath("/admin");
}

export async function sendPendingNow() {
  if (!(await isAdmin())) return;
  const c = mailConfig();
  if (c) await deliverDue(getDb(), smtpSender(c), c, Date.now() + 24 * 3600_000); // auch geplante Wiederholungen sofort
  revalidatePath("/admin");
}

/* ---------- Bewertungen ---------- */
export async function moderateReview(form: FormData) {
  if (!(await isAdmin())) return;
  const id = Number(form.get("id"));
  const status = String(form.get("status") ?? "") as ReviewStatus;
  if (Number.isInteger(id) && ["approved", "hidden", "pending"].includes(status)) setReviewStatus(getDb(), id, status);
  revalidatePath("/admin");
  revalidatePath("/", "layout"); // Startseite zeigt freigegebene Bewertungen
}
