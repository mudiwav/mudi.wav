import Link from "next/link";
import { connection } from "next/server";
import { getService, getStylist, TEAM } from "@/lib/content";
import { adminPassword, isAdmin } from "@/lib/auth";
import { bookingCode } from "@/lib/api";
import { getDb, listBookings, listClosures, listOutbox } from "@/lib/db";
import { longDate, shortDate } from "@/lib/format";
import { money } from "@/lib/i18n";
import { addDays, berlinNow, isDayKey, toHHMM } from "@/lib/time";
import { cancelBooking, logout, removeClosure } from "./actions";
import { ClosureForm, ConfirmSubmit, LoginForm } from "./ui";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const TABS = [["termine", "Termine"], ["tage", "Schließtage"], ["post", "Postausgang"]] as const;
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
  const outbox = listOutbox(db, 100);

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
            {label}{k === "post" && outbox.length ? ` (${outbox.length})` : ""}
          </Link>
        ))}
      </nav>

      {tab === "termine" && <Bookings from={from} to={to} today={now.key} />}
      {tab === "tage" && <Closures today={now.key} />}
      {tab === "post" && (
        <section aria-label="Postausgang">
          <p className="muted admin-note">E-Mails, die an Kund:innen gehen würden. In diesem Konzeptentwurf ist kein Mailserver angeschlossen – deshalb landen sie hier.</p>
          {outbox.length === 0 && <p className="muted">Noch keine E-Mails.</p>}
          {outbox.map((m) => (
            <details className="admin-mail" key={m.id}>
              <summary>
                <span>{m.subject}</span>
                <small>an {m.to} · {new Date(m.createdAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" })}</small>
              </summary>
              <pre>{m.body}</pre>
            </details>
          ))}
        </section>
      )}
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
