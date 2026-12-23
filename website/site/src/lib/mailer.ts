/**
 * E-Mail-Versand über SMTP (nodemailer). Jede Mail liegt zuerst im Postausgang (Datenbank)
 * und wird von dort verschickt – schlägt der Versand fehl, wird er automatisch wiederholt.
 * Ohne SMTP-Konfiguration werden Mails nur gespeichert (Status „stored“).
 */
import "server-only";
import { createTransport, type Transporter } from "nodemailer";
import {
  claimMail, dueMailIds, getDb, getMail, markMailFailed, markMailSent, releaseStuckMails,
  type Db, type OutboxMail,
} from "./db";

export type TlsMode = "ssl" | "starttls" | "none";

export interface MailConfig {
  host: string;
  port: number;
  tls: TlsMode;
  user: string | null;
  pass: string | null;
  from: string;
  replyTo: string | null;
  notify: string | null;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/** Liest die SMTP-Einstellungen; null = kein Versand eingerichtet (oder unvollständig) */
export function mailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig | null {
  const host = env.SMTP_HOST?.trim();
  const from = env.MAIL_FROM?.trim();
  if (!host || !from) return null;
  const tlsRaw = env.SMTP_TLS?.trim().toLowerCase();
  let tls: TlsMode = tlsRaw === "ssl" || tlsRaw === "none" || tlsRaw === "starttls" ? tlsRaw : env.SMTP_PORT === "465" ? "ssl" : "starttls";
  // Unverschlüsselt nur zu einem Mailserver auf demselben Rechner (z. B. Test-Server), nie übers Netz
  if (tls === "none" && !LOCAL_HOSTS.has(host)) tls = "starttls";
  const port = Number(env.SMTP_PORT) || (tls === "ssl" ? 465 : 587);
  let pass = env.SMTP_PASS ?? null;
  // Google zeigt App-Passwörter in Vierergruppen mit Leerzeichen an – die gehören nicht dazu
  if (pass && isGmail(host)) pass = pass.replace(/\s+/g, "");
  return {
    host, port, tls,
    user: env.SMTP_USER?.trim() || null,
    pass,
    from,
    replyTo: env.MAIL_REPLY_TO?.trim() || null,
    notify: env.MAIL_NOTIFY?.trim() || null,
  };
}

const isGmail = (host: string) => /(^|\.)(gmail|googlemail)\.com$/i.test(host);
/** Reine Adresse aus "Name <adresse>" */
const addressOf = (from: string) => (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();

/** Hinweise auf Einstellungen, die so wahrscheinlich nicht funktionieren */
export function configWarnings(c: MailConfig): string[] {
  const out: string[] = [];
  if (!c.user && c.tls !== "none") out.push("SMTP_USER fehlt – die meisten Mailserver verlangen eine Anmeldung.");
  if (c.user && !c.pass) out.push("SMTP_PASS fehlt.");
  if (isGmail(c.host)) {
    if (c.user && addressOf(c.from) !== c.user.toLowerCase()) {
      out.push(`Gmail verschickt nur mit der eigenen Adresse als Absender: MAIL_FROM sollte ${c.user} enthalten, z. B. "FADEN Krefeld <${c.user}>".`);
    }
    if (c.pass && c.pass.length !== 16) out.push("Ein Gmail-App-Passwort hat genau 16 Buchstaben. Das normale Google-Passwort funktioniert nicht.");
  }
  return out;
}

/** Verständlicher Hinweis zu typischen SMTP-Fehlern */
export function errorHint(error: string | null): string | null {
  if (!error) return null;
  const e = error.toLowerCase();
  if (/535|534|invalid login|username and password not accepted|authentication (failed|unsuccessful)|application-specific password/.test(e)) {
    return "Anmeldung abgelehnt: SMTP_USER/SMTP_PASS prüfen. Bei Gmail ein App-Passwort verwenden (nicht das normale Passwort, 2-Faktor-Anmeldung muss an sein).";
  }
  if (/enotfound|eai_again|getaddrinfo/.test(e)) return "Mailserver nicht gefunden: SMTP_HOST prüfen (Tippfehler?) und ob der Computer online ist.";
  if (/econnrefused|etimedout|timeout|econnreset|greeting never received/.test(e)) {
    return "Mailserver nicht erreichbar: SMTP_PORT prüfen (587 oder 465) – manche Netzwerke (z. B. Gäste-WLAN) sperren diese Ports.";
  }
  if (/wrong version number|ssl routines|certificate|self.signed|tls/.test(e)) return "Verschlüsselung passt nicht: bei Port 465 SMTP_TLS=ssl, bei Port 587 SMTP_TLS=starttls.";
  if (/sender address|not owned by user|553|5\.7\.1/.test(e)) return "Absender abgelehnt: MAIL_FROM muss die Adresse des SMTP-Kontos sein.";
  if (/550|recipient|mailbox unavailable|user unknown/.test(e)) return "Empfänger abgelehnt: Gibt es die Empfänger-Adresse wirklich?";
  if (/daily (user )?sending limit|limit exceeded|421|452/.test(e)) return "Versandlimit erreicht oder Server ausgelastet – später erneut versuchen.";
  return null;
}

/** Beschreibung für den Admin-Bereich (ohne Passwort) */
export function describeConfig(c: MailConfig): string {
  const tls = c.tls === "ssl" ? "SSL/TLS" : c.tls === "starttls" ? "STARTTLS" : "unverschlüsselt (nur lokal)";
  return `${c.host}:${c.port} · ${tls}${c.user ? ` · Benutzer ${c.user}` : ""}`;
}

export type SendFn = (mail: OutboxMail) => Promise<void>;

let cached: { key: string; transport: Transporter } | null = null;

function transportFor(c: MailConfig): Transporter {
  const key = JSON.stringify(c);
  if (cached?.key === key) return cached.transport;
  const transport = createTransport({
    host: c.host,
    port: c.port,
    secure: c.tls === "ssl",
    requireTLS: c.tls === "starttls",
    ignoreTLS: c.tls === "none",
    auth: c.user ? { user: c.user, pass: c.pass ?? "" } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  cached = { key, transport };
  return transport;
}

/** Versendet eine Mail aus dem Postausgang über SMTP */
export function smtpSender(c: MailConfig): SendFn {
  return async (m) => {
    await transportFor(c).sendMail({
      from: c.from,
      to: m.to,
      replyTo: c.replyTo ?? undefined,
      subject: m.subject,
      text: m.body,
      html: m.html ?? undefined,
      icalEvent: m.ics ? { method: /METHOD:CANCEL/.test(m.ics) ? "CANCEL" : "PUBLISH", filename: "termin.ics", content: m.ics } : undefined,
      headers: { "Auto-Submitted": "auto-generated" },
    });
  };
}

/** Wartezeit vor dem nächsten Versuch (Minuten) – nach dem 5. Versuch wird aufgegeben */
export const RETRY_MINUTES = [1, 5, 15, 60];
const LEASE_MS = 5 * 60_000;

/** Fehlertext ohne Zugangsdaten */
function errorText(e: unknown, c: MailConfig | null): string {
  let msg = e instanceof Error ? e.message : String(e);
  if (c?.pass) msg = msg.split(c.pass).join("***");
  return msg.replace(/\s+/g, " ").trim() || "Unbekannter Fehler";
}

/** Versucht eine reservierte Mail zu senden und speichert das Ergebnis */
async function deliverClaimed(db: Db, m: OutboxMail, send: SendFn, c: MailConfig | null, now: number): Promise<boolean> {
  try {
    await send(m);
    markMailSent(db, m.id);
    return true;
  } catch (e) {
    const wait = RETRY_MINUTES[m.attempts - 1];
    markMailFailed(db, m.id, errorText(e, c), wait === undefined ? null : new Date(now + wait * 60_000).toISOString());
    return false;
  }
}

/** Alle fälligen Mails senden. Gibt zurück, wie viele gesendet bzw. fehlgeschlagen sind. */
export async function deliverDue(db: Db, send: SendFn, c: MailConfig | null = null, now = Date.now()): Promise<{ sent: number; failed: number }> {
  releaseStuckMails(db, new Date(now).toISOString());
  let sent = 0, failed = 0;
  for (const id of dueMailIds(db, new Date(now).toISOString())) {
    if (!claimMail(db, id, new Date(now + LEASE_MS).toISOString())) continue;
    const m = getMail(db, id)!;
    if (await deliverClaimed(db, m, send, c, now)) sent++;
    else failed++;
  }
  return { sent, failed };
}

/* ---------- Hintergrund-Versand im laufenden Server ---------- */
const state = globalThis as unknown as { fadenMailer?: { running: boolean; again: boolean; timer?: NodeJS.Timeout } };

async function runOnce() {
  const c = mailConfig();
  if (!c) return;
  const s = (state.fadenMailer ??= { running: false, again: false });
  if (s.running) { s.again = true; return; }
  s.running = true;
  try {
    do {
      s.again = false;
      const r = await deliverDue(getDb(), smtpSender(c), c);
      if (r.failed) console.warn(`[mail] ${r.failed} E-Mail(s) nicht gesendet – neuer Versuch folgt`);
    } while (s.again);
  } catch (e) {
    console.error("[mail] Versand-Durchlauf fehlgeschlagen:", errorText(e, c));
  } finally {
    s.running = false;
  }
}

/** Versand anstoßen (z. B. direkt nach einer Buchung) – läuft im Hintergrund */
export function kickMailer() {
  if (!mailConfig()) return;
  setTimeout(() => void runOnce(), 0);
}

/** Einmal beim Serverstart: regelmäßig fällige Mails und Wiederholungen verschicken */
export function startMailWorker() {
  const s = (state.fadenMailer ??= { running: false, again: false });
  if (s.timer) return;
  s.timer = setInterval(() => void runOnce(), 30_000);
  s.timer.unref();
  kickMailer();
}

/** Eine einzelne Mail sofort senden (Admin: „Erneut senden“, Test-Mail) */
export async function deliverNow(db: Db, id: number): Promise<{ ok: boolean; error?: string }> {
  const c = mailConfig();
  if (!c) return { ok: false, error: "Kein Mailserver eingerichtet." };
  if (!claimMail(db, id, new Date(Date.now() + LEASE_MS).toISOString())) return { ok: false, error: "Diese E-Mail wird bereits verarbeitet." };
  const ok = await deliverClaimed(db, getMail(db, id)!, smtpSender(c), c, Date.now());
  return ok ? { ok } : { ok, error: getMail(db, id)?.lastError ?? "Versand fehlgeschlagen." };
}
