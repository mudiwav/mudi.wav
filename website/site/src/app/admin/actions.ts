"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { checkPassword, endSession, isAdmin, startSession, adminPassword } from "@/lib/auth";
import { cancelBySalon } from "@/lib/booking";
import { addClosure, deleteClosure, getBookingById, getDb } from "@/lib/db";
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
