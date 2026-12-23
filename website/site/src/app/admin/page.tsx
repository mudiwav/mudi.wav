import Link from "next/link";
import { connection } from "next/server";
import { getService, getStylist, TEAM } from "@/lib/content";
import { adminPassword, isAdmin } from "@/lib/auth";
import { bookingCode } from "@/lib/api";
import { countOutbox, getDb, listBookings, listClosures, listOutbox, listReviews, reviewStats, type MailStatus, type Review } from "@/lib/db";
import { configWarnings, describeConfig, errorHint, mailConfig } from "@/lib/mailer";
import { longDate, shortDate } from "@/lib/format";
import { money } from "@/lib/i18n";
import { addDays, berlinNow, isDayKey, toHHMM } from "@/lib/time";
import { cancelBooking, logout, moderateReview, removeClosure, resendMail, sendPendingNow } from "./actions";
import { Stars } from "@/components/Stars";
import { ClosureForm, ConfirmSubmit, LoginForm, TestMailForm } from "./ui";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const TABS = [["termine", "Termine"], ["bewertungen", "Bewertungen"], ["tage", "Schließtage"], ["post", "Postausgang"]] as const;
const RANGE = 14;

export default async function AdminPage({ searchParams }: Props) {
  await connection();
  if (!(await isAdmin())) {
    const configured = !!adminPassword();
    return (
      <div className="admin-wrap admin-wrap--narrow">
        <p className="logo"><span className="logo__word">FADEN</span><span className="logo__sub">Salon-Verwaltung</span></p>
        <h1 className="admin-title">Anmelden</h1>
        {configured ? (
          <LoginForm demoHint={process.env.NODE_ENV !== "production" && !process.env.ADMIN_PASSWORD} />
        ) : (
          <p className="alert">Der Admin-Bereich ist deaktiviert: Bitte die Umgebungsvariable ADMIN_PASSWORD (mind. 8 Zeichen) setzen und den Server neu starten.</p>
        )}
        <p style={{ marginTop: "2rem" }}><Link className="link-arrow" href="/">← Zur Website</Link></p>
      </div>
    );
  }

  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as string) : "termine";
  const db = getDb();
  const now = berlinNow();
  const from = typeof sp.von === "string" && isDayKey(sp.von) ? sp.von : now.key;
  const to = addDays(from, RANGE - 1);

  const todays = listBookings(db, now.key, now.key).filter((b) => b.status === "confirmed");
  const week = listBookings(db, now.key, addDays(now.key, 6)).filter((b) => b.status === "confirmed");
  const mailCounts = countOutbox(db);
  const mailProblems = mailCounts.failed;
  const reviewsWaiting = listReviews(db, "pending").length;

  return (
    <div className="admin-wrap">
      <header className="admin-head">
        <Link href="/admin" className="logo"><span className="logo__word">FADEN</span><span className="logo__sub">Salon-Verwaltung</span></Link>
        <div className="admin-head__right">
          <Link className="admin-link" href="/" target="_blank">Website ansehen ↗</Link>
          <form action={logout}><button className="admin-link" type="submit">Abmelden</button></form>
        </div>
      </header>

      <section className="admin-stats" aria-label="Überblick">
        <div><strong>{todays.length}</strong><span>Termine heute</span></div>
        <div><strong>{week.length}</strong><span>in den nächsten 7 Tagen</span></div>
        <div><strong>{money("de", week.reduce((s, b) => s + b.totalCents, 0) / 100, true)}</strong><span>Umsatz (7 Tage, online)</span></div>
      </section>

      <nav className="admin-tabs" aria-label="Bereiche">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/admin?tab=${k}`} aria-current={tab === k ? "page" : undefined}>
            {label}
            {k === "bewertungen" && reviewsWaiting > 0 && <span className="admin-tabs__badge" aria-label={`${reviewsWaiting} warten auf Freigabe`}>{reviewsWaiting}</span>}
            {k === "post" && mailProblems > 0 && <span className="admin-tabs__badge" aria-label={`${mailProblems} fehlgeschlagen`}>{mailProblems}</span>}
          </Link>
        ))}
      </nav>

      {tab === "termine" && <Bookings from={from} to={to} today={now.key} />}
      {tab === "bewertungen" && <ReviewsAdmin />}
      {tab === "tage" && <Closures today={now.key} />}
      {tab === "post" && <Outbox />}
    </div>
  );
}

function Bookings({ from, to, today }: { from: string; to: string; today: string }) {
  const list = listBookings(getDb(), from, to);
  const byDay = new Map<string, typeof list>();
  for (const b of list) byDay.set(b.date, [...(byDay.get(b.date) ?? []), b]);
  return (
    <section aria-label="Termine">
      <div className="admin-range">
        <Link className="admin-link" href={`/admin?tab=termine&von=${addDays(from, -RANGE)}`}>← früher</Link>
        <form className="admin-range__form" action="/admin" method="get">
          <input type="hidden" name="tab" value="termine" />
          <label htmlFor="von" className="visually-hidden">Ab Datum</label>
          <input id="von" name="von" type="date" defaultValue={from} />
          <button className="admin-link" type="submit">Anzeigen</button>
        </form>
        <span className="muted">{shortDate("de", from)} – {shortDate("de", to)}</span>
        {from !== today && <Link className="admin-link" href="/admin?tab=termine">Heute</Link>}
        <Link className="admin-link" href={`/admin?tab=termine&von=${addDays(from, RANGE)}`}>später →</Link>
      </div>
      {list.length === 0 && <p className="muted">In diesem Zeitraum gibt es keine Termine.</p>}
      {[...byDay].map(([day, items]) => (
        <div className="admin-day" key={day}>
          <h2 className="admin-day__title">{longDate("de", day)}{day === today ? " · heute" : ""}</h2>
          <ul>
            {items.map((b) => {
              const svc = getService(b.serviceId);
              return (
                <li key={b.id} className={`admin-bk${b.status === "cancelled" ? " is-cancelled" : ""}`}>
                  <span className="admin-bk__time">{toHHMM(b.startMin)}–{toHHMM(b.endMin)}</span>
                  <span className="admin-bk__main">
                    <strong>{svc?.name.de ?? b.serviceId}</strong> bei {getStylist(b.stylistId)?.name.split(" ")[0] ?? b.stylistId}
                    <small>
                      {b.name} · <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`}>{b.phone}</a> · <a href={`mailto:${b.email}`}>{b.email}</a>
                      {b.note && <> · „{b.note}“</>}
                    </small>
                  </span>
                  <span className="admin-bk__price">{money("de", b.totalCents / 100, true)}<small>{bookingCode(b.token)}</small></span>
                  <span className="admin-bk__act">
                    {b.status === "cancelled" ? (
                      <em>storniert{b.cancelledBy === "customer" ? " (Kund:in)" : ""}</em>
                    ) : (
                      <form action={cancelBooking}>
                        <input type="hidden" name="id" value={b.id} />
                        <ConfirmSubmit label="Absagen" question={`Termin von ${b.name} wirklich absagen? Die Kundin / der Kunde bekommt eine E-Mail.`} />
                      </form>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <p className="muted admin-note">Team: {TEAM.map((m) => m.name).join(", ")}. Neue Termine kommen über die Online-Buchung.</p>
    </section>
  );
}

function Closures({ today }: { today: string }) {
  const closures = listClosures(getDb());
  const upcoming = closures.filter((c) => c.to >= today);
  const past = closures.filter((c) => c.to < today);
  return (
    <section aria-label="Schließtage" className="admin-grid">
      <div>
        <h2 className="admin-sub">Eingetragen</h2>
        <p className="muted admin-note">Gesetzliche Feiertage in NRW werden automatisch berücksichtigt. Hier trägst du Urlaub, Fortbildungen oder abweichende Öffnungszeiten ein. Eigene Einträge gehen Feiertagen vor.</p>
        {upcoming.length === 0 && <p className="muted">Keine kommenden Schließtage.</p>}
        <ul>
          {upcoming.map((c) => (
            <li key={c.id} className="admin-closure">
              <span>
                <strong>{shortDate("de", c.from)}{c.to !== c.from ? ` – ${shortDate("de", c.to)}` : ""}</strong>
                <small>{c.labelDe}{c.labelEn && c.labelEn !== c.labelDe ? ` / ${c.labelEn}` : ""}</small>
              </span>
              <span className="muted">{c.open && c.close ? `${c.open}–${c.close}` : "geschlossen"}</span>
              <form action={removeClosure}>
                <input type="hidden" name="id" value={c.id} />
                <ConfirmSubmit label="Löschen" question={`„${c.labelDe}“ wirklich löschen?`} />
              </form>
            </li>
          ))}
        </ul>
        {past.length > 0 && <p className="muted admin-note">{past.length} vergangene Einträge ausgeblendet.</p>}
      </div>
      <div>
        <h2 className="admin-sub">Neuer Eintrag</h2>
        <ClosureForm today={today} />
      </div>
    </section>
  );
}

const STATUS_LABEL: Record<MailStatus, string> = {
  sent: "gesendet", pending: "wartet", sending: "wird gesendet", failed: "fehlgeschlagen", stored: "nur gespeichert",
};
const KIND_LABEL: Record<string, string> = { confirmation: "Bestätigung", cancellation: "Absage", notify: "Kopie an Salon", test: "Test", info: "Info" };
const when = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });

function Outbox() {
  const db = getDb();
  const config = mailConfig();
  const mails = listOutbox(db, 100);
  const counts = countOutbox(db);
  const waiting = counts.pending + counts.sending;
  return (
    <section aria-label="Postausgang">
      <div className={`admin-mailcfg${config ? " is-on" : ""}`}>
        {config ? (
          <>
            <p><strong>E-Mail-Versand aktiv</strong> · Absender {config.from}{config.notify ? ` · Kopie an ${config.notify}` : ""}</p>
            <p className="muted">{describeConfig(config)}{config.replyTo ? ` · Antworten an ${config.replyTo}` : ""}</p>
            {configWarnings(config).map((w) => <p key={w} className="admin-warn">⚠ {w}</p>)}
            <TestMailForm />
          </>
        ) : (
          <>
            <p><strong>Kein Mailserver eingerichtet</strong> – E-Mails werden nur hier gespeichert und nicht verschickt.</p>
            <p className="muted">Zum Einschalten SMTP_HOST, SMTP_USER, SMTP_PASS und MAIL_FROM setzen (siehe README) und den Server neu starten.</p>
          </>
        )}
      </div>
      <div className="admin-mailstats">
        <span>{counts.sent} gesendet</span>
        <span>{waiting} wartend</span>
        <span className={counts.failed ? "is-bad" : ""}>{counts.failed} fehlgeschlagen</span>
        <span>{counts.stored} nur gespeichert</span>
        {config && waiting > 0 && (
          <form action={sendPendingNow}><button type="submit" className="admin-link">Wartende jetzt senden</button></form>
        )}
      </div>
      {mails.length === 0 && <p className="muted">Noch keine E-Mails.</p>}
      {mails.map((m) => (
        <details className="admin-mail" key={m.id}>
          <summary>
            <span className="admin-mail__top">
              <span>{m.subject}</span>
              <span className={`admin-badge admin-badge--${m.status}`}>{STATUS_LABEL[m.status]}</span>
            </span>
            <small>
              {KIND_LABEL[m.kind] ?? m.kind} an {m.to} · erstellt {when(m.createdAt)}
              {m.sentAt && <> · gesendet {when(m.sentAt)}</>}
              {m.attempts > 0 && m.status !== "sent" && <> · {m.attempts} Versuch{m.attempts > 1 ? "e" : ""}</>}
              {m.status === "pending" && m.nextAttemptAt && m.attempts > 0 && <> · nächster Versuch {when(m.nextAttemptAt)}</>}
            </small>
            {m.lastError && m.status !== "sent" && <small className="admin-mail__err">Fehler: {m.lastError}</small>}
            {m.status !== "sent" && errorHint(m.lastError) && <small className="admin-mail__hint">→ {errorHint(m.lastError)}</small>}
          </summary>
          <div className="admin-mail__actions">
            {m.html && <a className="admin-link" href={`/admin/mail/${m.id}`} target="_blank" rel="noopener">Als E-Mail ansehen ↗</a>}
            {m.ics && <span className="muted">mit Kalender-Anhang (termin.ics)</span>}
            {config && (m.status === "failed" || m.status === "stored") && (
              <form action={resendMail}>
                <input type="hidden" name="id" value={m.id} />
                <button type="submit" className="admin-link">{m.status === "stored" ? "Jetzt senden" : "Erneut senden"}</button>
              </form>
            )}
          </div>
          <pre>{m.body}</pre>
        </details>
      ))}
    </section>
  );
}

const REVIEW_STATE: Record<Review["status"], string> = { pending: "wartet auf Freigabe", approved: "veröffentlicht", hidden: "ausgeblendet" };

function ReviewsAdmin() {
  const db = getDb();
  const all = listReviews(db);
  const { count, average } = reviewStats(db);
  const groups = (["pending", "approved", "hidden"] as const).map((s) => [s, all.filter((r) => r.status === s)] as const);
  const action = (r: Review, status: Review["status"], label: string, cls = "admin-link") => (
    <form action={moderateReview}>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={cls}>{label}</button>
    </form>
  );
  return (
    <section aria-label="Bewertungen">
      <p className="admin-note">
        Bewerten kann nur, wer einen Termin hatte (über den persönlichen Termin-Link, bis 60 Tage danach). Bitte auch kritische
        Bewertungen freigeben und nur bei Beleidigungen, persönlichen Daten oder Spam ausblenden – nur positive zu zeigen wäre
        irreführend (§ 5b UWG).
      </p>
      <p className="muted">Auf der Website: {count ? `${count} Bewertung${count === 1 ? "" : "en"}, Ø ${average.toFixed(1).replace(".", ",")}` : "noch keine (der Bereich ist ausgeblendet)"}</p>
      {all.length === 0 && <p className="muted">Noch keine Bewertungen eingegangen.</p>}
      {groups.map(([status, list]) => list.length > 0 && (
        <div className="admin-day" key={status}>
          <h2 className="admin-day__title">{REVIEW_STATE[status].replace(/^./, (c) => c.toUpperCase())} ({list.length})</h2>
          <ul>
            {list.map((r) => (
              <li key={r.id} className="admin-rv">
                <span className="admin-rv__stars"><Stars value={r.rating} label={`${r.rating} von 5 Sternen`} /></span>
                <span className="admin-bk__main">
                  <strong>{r.author}</strong> · {getService(r.serviceId)?.name.de ?? r.serviceId} bei {getStylist(r.stylistId)?.name.split(" ")[0] ?? r.stylistId} am {shortDate("de", r.visitDate)}
                  <small>{r.text ? `„${r.text}“` : "ohne Text"}</small>
                </span>
                <span className="admin-bk__act">
                  {status !== "approved" && action(r, "approved", "Freigeben", "btn btn--solid admin-rv__ok")}
                  {status !== "hidden" && action(r, "hidden", "Ausblenden", "admin-link admin-link--danger")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
