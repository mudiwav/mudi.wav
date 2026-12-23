/** Prüfung der Buchungsdaten. Wird auf dem Server ausgeführt; der Client zeigt dieselben Fehler vorab. */
import { getService, getStylist, isLang, type Lang } from "./content";
import type { DictKey } from "./i18n";
import { isDayKey, isHHMM } from "./time";

export interface BookingInput {
  service: string;
  stylist: string;
  date: string;
  time: string;
  name: string;
  email: string;
  phone: string;
  note: string;
  lang: Lang;
}

export type FieldErrors = Partial<Record<"name" | "email" | "phone" | "consent" | "slot", DictKey>>;

// Steuerzeichen (außer Zeilenumbruch in der Anmerkung) entfernen
export const clean = (v: unknown, max: number, multiline = false) =>
  typeof v === "string"
    ? v.replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, "").trim().slice(0, max)
    : "";

export const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export function validateContact(name: string, email: string, phone: string): FieldErrors {
  const errors: FieldErrors = {};
  if (name.length < 2) errors.name = "err.name";
  if (!EMAIL_RE.test(email) || email.length > 120) errors.email = "err.email";
  const digits = phone.replace(/\D/g, "");
  if (!/^[+\d\s()/-]+$/.test(phone) || digits.length < 6 || digits.length > 18) errors.phone = "err.phone";
  return errors;
}

export function parseBookingInput(body: unknown):
  | { ok: true; value: BookingInput }
  | { ok: false; errors: FieldErrors; spam?: boolean } {
  if (!body || typeof body !== "object") return { ok: false, errors: { slot: "bk.error" } };
  const b = body as Record<string, unknown>;

  // Honeypot: Menschen sehen dieses Feld nicht, Bots füllen es aus
  if (typeof b.website === "string" && b.website.trim() !== "") return { ok: false, errors: { slot: "bk.error" }, spam: true };

  const value: BookingInput = {
    service: clean(b.service, 40),
    stylist: clean(b.stylist, 40),
    date: clean(b.date, 10),
    time: clean(b.time, 5),
    name: clean(b.name, 80),
    email: clean(b.email, 120).toLowerCase(),
    phone: clean(b.phone, 30),
    note: clean(b.note, 500, true),
    lang: isLang(b.lang) ? b.lang : "de",
  };
  const errors = validateContact(value.name, value.email, value.phone);
  if (b.consent !== true) errors.consent = "err.consent";
  const svc = getService(value.service);
  const stylistOk = value.stylist === "any" || (!!getStylist(value.stylist) && !!svc && getStylist(value.stylist)!.skills.includes(svc.cat));
  if (!svc || !stylistOk || !isDayKey(value.date) || !isHHMM(value.time)) errors.slot = "bk.error";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}
