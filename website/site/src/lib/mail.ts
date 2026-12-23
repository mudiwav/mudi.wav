/**
 * Inhalte der E-Mails (Text + HTML + Kalender-Anhang). Sie werden in den Postausgang gelegt;
 * den Versand übernimmt mailer.ts.
 */
import "server-only";
import { BRAND, CONTACT, getService, getStylist, type Lang } from "./content";
import { addOutbox, type Booking, type Db, type MailKind } from "./db";
import { href, locale, money } from "./i18n";
import { buildIcs } from "./ics";
import { kickMailer, mailConfig } from "./mailer";
import { berlinToUtc, dateOf, toHHMM } from "./time";

export const siteUrl = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export function formatWhen(b: Pick<Booking, "date" | "startMin" | "lang">) {
  const day = new Intl.DateTimeFormat(locale(b.lang), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(dateOf(b.date));
  return `${day}, ${toHHMM(b.startMin)}${b.lang === "de" ? " Uhr" : ""}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const ADDRESS = `${CONTACT.street} · ${CONTACT.zip} ${CONTACT.city}`;

interface MailContent {
  lang: Lang;
  preheader: string;
  greeting: string;
  title: string;
  intro: string;
  rows: Array<[string, string]>;
  button?: { href: string; label: string };
  note?: string;
}

/** Schlichte, in allen gängigen Mailprogrammen lesbare HTML-Mail im Stil der Website */
export function renderHtml(c: MailContent): string {
  const rows = c.rows.map(([k, v]) => `
          <tr>
            <td style="padding:10px 0;border-bottom:1px solid #e7dfd0;color:#7a7163;font-size:14px;width:38%;vertical-align:top">${esc(k)}</td>
            <td style="padding:10px 0;border-bottom:1px solid #e7dfd0;color:#1d1a16;font-size:15px;text-align:right">${esc(v)}</td>
          </tr>`).join("");
  const button = c.button ? `
          <tr><td colspan="2" style="padding:28px 0 4px" align="center">
            <a href="${esc(c.button.href)}" style="display:inline-block;background:#14120f;color:#f1e9da;text-decoration:none;font-size:13px;letter-spacing:2px;text-transform:uppercase;white-space:nowrap;padding:14px 26px">${esc(c.button.label)}</a>
          </td></tr>` : "";
  const demo = c.lang === "de"
    ? "Konzeptentwurf – FADEN ist ein fiktiver Salon."
    : "Concept draft – FADEN is a fictional salon.";
  return `<!DOCTYPE html>
<html lang="${c.lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.title)}</title></head>
<body style="margin:0;padding:0;background:#f1ece3">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1ece3">
    <tr><td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fbf8f2;font-family:Helvetica,Arial,sans-serif">
        <tr><td style="background:#100f0d;padding:26px 32px">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:9px;color:#eee7da">${BRAND}</div>
          <div style="font-size:10px;letter-spacing:5px;color:#c4a46c;margin-top:6px">KREFELD</div>
        </td></tr>
        <tr><td style="padding:32px 32px 8px">
          <p style="margin:0 0 14px;color:#4a443b;font-size:15px">${esc(c.greeting)}</p>
          <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:28px;line-height:1.2;color:#14120f">${esc(c.title)}</h1>
          <p style="margin:0 0 18px;color:#4a443b;font-size:15px;line-height:1.6">${esc(c.intro)}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}${button}
          </table>
          ${c.note ? `<p style="margin:22px 0 0;color:#7a7163;font-size:13px;line-height:1.6">${esc(c.note)}</p>` : ""}
        </td></tr>
        <tr><td style="padding:26px 32px 30px;color:#7a7163;font-size:12px;line-height:1.7">
          ${BRAND} · ${esc(ADDRESS)}<br>${esc(CONTACT.phone)} · ${esc(CONTACT.email)}<br><span style="color:#a39b8c">${esc(demo)}</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** Textfassung derselben Mail (für Mailprogramme ohne HTML) */
export function renderText(c: MailContent): string {
  const width = Math.max(...c.rows.map(([k]) => k.length));
  return [
    c.greeting, "", c.title, "", c.intro, "",
    ...c.rows.map(([k, v]) => `${(k + ":").padEnd(width + 2)}${v}`),
    ...(c.button ? ["", `${c.button.label}: ${c.button.href}`] : []),
    ...(c.note ? ["", c.note] : []),
    "", "—", `${BRAND} · ${ADDRESS} · ${CONTACT.phone}`,
  ].join("\n");
}

function enqueue(db: Db, kind: MailKind, to: string, subject: string, content: MailContent, bookingId: number | null, ics?: string, kick = true) {
  const id = addOutbox(db, {
    to, subject, kind, bookingId,
    body: renderText(content),
    html: renderHtml(content),
    ics: ics ?? null,
    status: mailConfig() ? "pending" : "stored",
  });
  if (kick) kickMailer(); // sendet nach Abschluss der laufenden Transaktion im Hintergrund
  return id;
}

function calendarFor(b: Booking, cancelled: boolean) {
  const svc = getService(b.serviceId)!;
  const de = b.lang === "de";
  return buildIcs({
    uid: `${b.token}@faden-krefeld`,
    start: berlinToUtc(b.date, b.startMin),
    end: berlinToUtc(b.date, b.endMin),
    summary: `${BRAND}: ${svc.name[b.lang]}`,
    location: `${BRAND}, ${CONTACT.street}, ${CONTACT.zip} ${CONTACT.city}`,
    description: `${de ? "Bei" : "With"} ${getStylist(b.stylistId)?.name ?? ""}\n${de ? "Termin verwalten" : "Manage booking"}: ${manageLink(b)}`,
    url: manageLink(b),
    cancelled,
    sequence: cancelled ? 1 : 0,
  });
}

const manageLink = (b: Booking) => `${siteUrl()}${href(b.lang, `/termin/${b.token}`)}`;

function bookingRows(b: Booking): Array<[string, string]> {
  const svc = getService(b.serviceId)!;
  const de = b.lang === "de";
  const from = svc.from ? (de ? "ab " : "from ") : "";
  return [
    [de ? "Leistung" : "Service", `${svc.name[b.lang]} (${svc.duration} ${de ? "Min." : "min"})`],
    [de ? "Bei" : "With", getStylist(b.stylistId)?.name ?? ""],
    [de ? "Termin" : "When", formatWhen(b)],
    [de ? "Preis" : "Price", `${from}${money(b.lang, b.totalCents / 100, true)} (${de ? "inkl. 10 % Online-Rabatt" : "incl. 10 % online discount"})`],
  ];
}

export function sendConfirmation(db: Db, b: Booking) {
  const de = b.lang === "de";
  enqueue(db, "confirmation", b.email, de ? `Terminbestätigung ${BRAND}: ${formatWhen(b)}` : `Booking confirmation ${BRAND}: ${formatWhen(b)}`, {
    lang: b.lang,
    preheader: formatWhen(b),
    greeting: de ? `Hallo ${b.name},` : `Hi ${b.name},`,
    title: de ? "Dein Termin steht." : "You're booked.",
    intro: de ? "Vielen Dank für deine Buchung. Wir freuen uns auf dich!" : "Thanks for booking. We're looking forward to seeing you!",
    rows: bookingRows(b),
    button: { href: manageLink(b), label: de ? "Termin ansehen oder stornieren" : "View or cancel" },
    note: de
      ? "Stornieren geht online bis 24 Stunden vor dem Termin. Den Termin für deinen Kalender findest du im Anhang."
      : "You can cancel online up to 24 hours before. The calendar entry is attached.",
  }, b.id, calendarFor(b, false));

  notifySalon(db, b, `Neue Buchung: ${getService(b.serviceId)?.name.de} · ${formatWhen({ ...b, lang: "de" })}`, "Neue Online-Buchung");
}

export function sendCancellation(db: Db, b: Booking, by: "customer" | "salon") {
  const de = b.lang === "de";
  enqueue(db, "cancellation", b.email, de ? `Termin storniert: ${formatWhen(b)}` : `Appointment cancelled: ${formatWhen(b)}`, {
    lang: b.lang,
    preheader: formatWhen(b),
    greeting: de ? `Hallo ${b.name},` : `Hi ${b.name},`,
    title: de ? "Termin storniert" : "Appointment cancelled",
    intro: by === "customer"
      ? (de ? "Dein Termin wurde wie gewünscht storniert." : "Your appointment has been cancelled as requested.")
      : (de ? "Leider müssen wir deinen Termin absagen. Bitte entschuldige die Umstände – buch dir gern einen neuen." : "Unfortunately we have to cancel your appointment. We're sorry – feel free to book a new one."),
    rows: bookingRows(b).slice(0, 3),
    button: { href: `${siteUrl()}${href(b.lang, "/termin")}`, label: de ? "Neuen Termin buchen" : "Book a new appointment" },
  }, b.id, calendarFor(b, true));

  if (by === "customer") notifySalon(db, b, `Storniert: ${getService(b.serviceId)?.name.de} · ${formatWhen({ ...b, lang: "de" })}`, "Online storniert");
}

/** Kopie an den Salon (MAIL_NOTIFY), immer auf Deutsch */
function notifySalon(db: Db, b: Booking, subject: string, title: string) {
  const to = mailConfig()?.notify ?? process.env.MAIL_NOTIFY?.trim();
  if (!to) return;
  const de = { ...b, lang: "de" as const };
  enqueue(db, "notify", to, subject, {
    lang: "de",
    preheader: subject,
    greeting: "Hallo Team,",
    title,
    intro: `${b.name} · ${b.phone} · ${b.email}${b.note ? ` · „${b.note}“` : ""}`,
    rows: bookingRows(de),
    button: { href: `${siteUrl()}/admin`, label: "Zur Salon-Verwaltung" },
  }, b.id);
}

/** Test-Mail aus dem Admin-Bereich */
export function enqueueTestMail(db: Db, to: string): number {
  const now = new Intl.DateTimeFormat("de-DE", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date());
  return enqueue(db, "test", to, `Test-E-Mail von ${BRAND}`, {
    lang: "de",
    preheader: "Der E-Mail-Versand funktioniert.",
    greeting: "Hallo,",
    title: "Der E-Mail-Versand funktioniert.",
    intro: `Diese Nachricht wurde am ${now} aus der Salon-Verwaltung verschickt. So sehen Bestätigungen für deine Kund:innen aus.`,
    rows: [["Absender", mailConfig()?.from ?? "–"], ["Antworten an", mailConfig()?.replyTo ?? "Absender"]],
  }, null, undefined, false); // wird vom Admin direkt gesendet
}
