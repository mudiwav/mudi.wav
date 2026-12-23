/**
 * Bestätigungs- und Storno-E-Mails. Ohne Mail-Zugang landen sie im Postausgang
 * (Datenbank, im Admin-Bereich sichtbar). Ein SMTP-Versand kann hier später angeschlossen werden.
 */
import "server-only";
import { BRAND, CONTACT, getService, getStylist } from "./content";
import { addOutbox, type Booking, type Db } from "./db";
import { href, locale, money } from "./i18n";
import { dateOf, toHHMM } from "./time";

export const siteUrl = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export function formatWhen(b: Pick<Booking, "date" | "startMin" | "lang">) {
  const day = new Intl.DateTimeFormat(locale(b.lang), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(dateOf(b.date));
  return `${day}, ${toHHMM(b.startMin)}${b.lang === "de" ? " Uhr" : ""}`;
}

export function sendConfirmation(db: Db, b: Booking) {
  const svc = getService(b.serviceId)!;
  const who = getStylist(b.stylistId)?.name ?? "";
  const link = `${siteUrl()}${href(b.lang, `/termin/${b.token}`)}`;
  const from = svc.from ? (b.lang === "de" ? "ab " : "from ") : "";
  const de = b.lang === "de";
  const body = [
    de ? `Hallo ${b.name},` : `Hi ${b.name},`,
    "",
    de ? "vielen Dank für deine Buchung. Dein Termin ist bestätigt:" : "thanks for booking. Your appointment is confirmed:",
    "",
    `${de ? "Leistung" : "Service"}: ${svc.name[b.lang]} (${svc.duration} ${de ? "Min." : "min"})`,
    `${de ? "Bei" : "With"}: ${who}`,
    `${de ? "Termin" : "When"}: ${formatWhen(b)}`,
    `${de ? "Preis" : "Price"}: ${from}${money(b.lang, b.totalCents / 100, true)} (${de ? "inkl. 10 % Online-Rabatt" : "incl. 10 % online discount"})`,
    "",
    de ? `Termin ansehen oder stornieren (bis 24 Stunden vorher): ${link}` : `View or cancel (up to 24 hours before): ${link}`,
    "",
    `${BRAND} · ${CONTACT.street} · ${CONTACT.zip} ${CONTACT.city} · ${CONTACT.phone}`,
  ].join("\n");
  addOutbox(db, {
    to: b.email,
    subject: de ? `Terminbestätigung ${BRAND}: ${formatWhen(b)}` : `Booking confirmation ${BRAND}: ${formatWhen(b)}`,
    body,
    bookingId: b.id,
  });
}

export function sendCancellation(db: Db, b: Booking, by: "customer" | "salon") {
  const de = b.lang === "de";
  const svc = getService(b.serviceId)!;
  const body = [
    de ? `Hallo ${b.name},` : `Hi ${b.name},`,
    "",
    by === "customer"
      ? (de ? "dein Termin wurde wie gewünscht storniert:" : "your appointment has been cancelled as requested:")
      : (de ? "leider müssen wir deinen Termin absagen. Bitte entschuldige die Umstände:" : "unfortunately we have to cancel your appointment. We're sorry for the inconvenience:"),
    "",
    `${svc.name[b.lang]} · ${formatWhen(b)}`,
    "",
    de ? `Neuen Termin buchen: ${siteUrl()}/termin` : `Book a new appointment: ${siteUrl()}/en/termin`,
    "",
    `${BRAND} · ${CONTACT.phone}`,
  ].join("\n");
  addOutbox(db, { to: b.email, subject: de ? `Termin storniert: ${formatWhen(b)}` : `Appointment cancelled: ${formatWhen(b)}`, body, bookingId: b.id });
}
