import type { Metadata } from "next";
import { connection } from "next/server";
import { Faq, faqJsonLd } from "@/components/Faq";
import { Reviews } from "@/components/Reviews";
import { BookLink } from "@/components/booking/BookLink";
import { Seal } from "@/components/Seal";
import { ServicesTabs } from "@/components/ServicesTabs";
import { Threads } from "@/components/Threads";
import { CONTACT, QUICK_SERVICES, SERVICES, TEAM, WEEKLY_HOURS, getService, isLang, type Lang } from "@/lib/content";
import { getDb, listClosures } from "@/lib/db";
import { shortDate, statusText, weekdayName } from "@/lib/format";
import { t } from "@/lib/i18n";
import { openStatus, upcomingSpecialDays } from "@/lib/schedule";
import { pageMeta, siteOrigin } from "@/lib/seo";
import { berlinNow, weekday } from "@/lib/time";
import { LiveStatus } from "@/components/LiveStatus";
import { Looks } from "@/components/Looks";
import { MobileBookBar } from "@/components/MobileBookBar";
import { NextSlots } from "@/components/NextSlots";
import { loadOpenings } from "@/lib/openings";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return pageMeta(isLang(lang) ? lang : "de", "/");
}

const WEEK = [1, 2, 3, 4, 5, 6, 0];

export default async function Home({ params }: Props) {
  const { lang: raw } = await params;
  const lang = raw as Lang;
  await connection();
  const db = getDb();
  const closures = listClosures(db);
  const openings = loadOpenings(db, getService(QUICK_SERVICES[0])!, "any", lang);
  const now = berlinNow();
  const status = openStatus(now, closures);
  const today = weekday(now.key);
  const special = upcomingSpecialDays(now.key, closures, lang);
  const dayList = (days: number[]) => WEEK.filter((d) => days.includes(d)).map((d) => weekdayName(lang, d, "short")).join(", ");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    name: "FADEN",
    url: siteOrigin() + (lang === "de" ? "/" : "/en"),
    telephone: CONTACT.phone,
    priceRange: "€€",
    address: { "@type": "PostalAddress", streetAddress: CONTACT.street, postalCode: CONTACT.zip, addressLocality: CONTACT.city, addressCountry: "DE" },
    openingHoursSpecification: WEEK.flatMap((d) => {
      const h = WEEKLY_HOURS[d];
      if (!h) return [];
      return [{ "@type": "OpeningHoursSpecification", dayOfWeek: `https://schema.org/${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}`, opens: h[0], closes: h[1] }];
    }),
    makesOffer: SERVICES.slice(0, 6).map((s) => ({ "@type": "Offer", name: s.name[lang], price: s.price, priceCurrency: "EUR" })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(lang)).replace(/</g, "\\u003c") }} />

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__text">
          <p className="eyebrow hero__eyebrow">{t(lang, "tagline")}</p>
          <h1 className="hero__title" id="hero-title">
            <span className="line"><span>{t(lang, "hero.title.a")}</span></span>
            <span className="line line--accent"><span>{t(lang, "hero.title.b")}</span></span>
          </h1>
          <p className="hero__lead">{t(lang, "hero.lead")}</p>
          <div className="hero__actions">
            <BookLink lang={lang} className="btn btn--solid">{t(lang, "cta.book")}</BookLink>
            <a className="link-arrow" href="#leistungen">{t(lang, "cta.prices")} <span aria-hidden="true">→</span></a>
          </div>
        </div>
        <div className="hero__art">
          <div className="arch"><Threads count={22} seed={11} /></div>
          <Seal lang={lang} />
        </div>
        <p className="hero__walkin">{t(lang, "offer")}</p>
      </section>

      <section className="section next" id="frei" aria-labelledby="nx-title">
        <div className="section__head" data-reveal>
          <p className="eyebrow">{t(lang, "nx.kicker")}</p>
          <h2 className="h2" id="nx-title">{t(lang, "nx.title")}</h2>
          <p className="section__lead">{t(lang, "nx.lead")}</p>
        </div>
        <div data-reveal style={{ "--d": 1 } as React.CSSProperties}>
          <NextSlots lang={lang} initial={openings} />
        </div>
      </section>

      <section className="section services" id="leistungen" aria-labelledby="svc-title">
        <div className="section__head" data-reveal>
          <p className="eyebrow">{t(lang, "services.kicker")}</p>
          <h2 className="h2" id="svc-title">{t(lang, "services.title")}</h2>
          <p className="section__lead">{t(lang, "services.lead")}</p>
        </div>
        <ServicesTabs lang={lang} />
      </section>

      <section className="section looks-sec" id="looks" aria-labelledby="lk-title">
        <div className="section__head" data-reveal>
          <p className="eyebrow">{t(lang, "lk.kicker")}</p>
          <h2 className="h2" id="lk-title">{t(lang, "lk.title")}</h2>
          <p className="section__lead">{t(lang, "lk.lead")}</p>
        </div>
        <div data-reveal style={{ "--d": 1 } as React.CSSProperties}>
          <Looks lang={lang} />
        </div>
      </section>

      <section className="section team" id="team" aria-labelledby="team-title">
        <div className="section__head section__head--center" data-reveal>
          <p className="eyebrow">{t(lang, "team.kicker")}</p>
          <h2 className="h2" id="team-title">{t(lang, "team.title")}</h2>
          <p className="section__lead">{t(lang, "team.lead")}</p>
        </div>
        <ul className="team-list" data-reveal>
          {TEAM.map((m, i) => (
            <li className="member" key={m.id} style={{ "--i": i } as React.CSSProperties}>
              <div className="member__mono" aria-hidden="true"><span>{m.initials}</span></div>
              <div className="member__body">
                <p className="member__role">{m.role[lang]}</p>
                <h3 className="member__name">{m.name}</h3>
                <p className="member__bio">{m.bio[lang]}</p>
                <p className="member__days">{t(lang, "team.days", { d: dayList(m.workdays) })}</p>
                <BookLink lang={lang} stylist={m.id} className="member__book">
                  {t(lang, "team.book", { n: m.name.split(" ")[0]! })}{"\u00a0"}<span aria-hidden="true">→</span>
                </BookLink>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Reviews lang={lang} />

      <section className="section info" id="zeiten" aria-label={t(lang, "hours.kicker")}>
        <div data-reveal>
          <p className="eyebrow">{t(lang, "hours.kicker")}</p>
          <h2 className="h2">{t(lang, "hours.title")}</h2>
          <LiveStatus lang={lang} closures={closures} initialText={statusText(lang, status)} initialOpen={status.open} className="info__status" />
          <ul className="hours">
            {WEEK.map((d) => {
              const h = WEEKLY_HOURS[d];
              return (
                <li key={d} className={`hours__row${h ? "" : " is-closed"}${d === today ? " is-today" : ""}`}>
                  <span>
                    {weekdayName(lang, d)}
                    {d === today && <em className="hours__badge">{t(lang, "hours.today")}</em>}
                  </span>
                  <span className="hours__time">{h ? `${h[0]} – ${h[1]}` : t(lang, "hours.closed")}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div data-reveal style={{ "--d": 1 } as React.CSSProperties}>
          <div className="special">
            <h3 className="h3">{t(lang, "hours.special")}</h3>
            {special.length ? (
              <ul>
                {special.map((s) => (
                  <li className="special__row" key={s.from}>
                    <span className="special__date">{shortDate(lang, s.from)}{s.to ? ` – ${shortDate(lang, s.to)}` : ""}</span>
                    <span className="special__label">{s.label}</span>
                    <span className="special__time">{s.hours ? `${s.hours[0]} – ${s.hours[1]}` : t(lang, "hours.closed")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="special__empty">{t(lang, "hours.none")}</p>
            )}
          </div>
          <div className="visit" id="kontakt">
            <h3 className="h3">{t(lang, "visit.title")}</h3>
            <address>
              FADEN · {t(lang, "tagline")}<br />
              {CONTACT.street}<br />
              {CONTACT.zip} {CONTACT.city}<br />
              <a href={CONTACT.phoneHref}>{CONTACT.phone}</a><br />
              <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
            </address>
            <p className="visit__note">{t(lang, "visit.note")}</p>
            <a className="btn btn--line" href={CONTACT.mapsHref} target="_blank" rel="noopener noreferrer">{t(lang, "cta.route")}</a>
          </div>
        </div>
      </section>

      <Faq lang={lang} />

      <section className="cta" aria-labelledby="cta-title" data-book-zone>
        <Threads count={30} seed={5} spread={1.6} fit="none" />
        <div className="cta__inner" data-reveal>
          <p className="eyebrow">{t(lang, "book.kicker")}</p>
          <h2 className="cta__title" id="cta-title">{t(lang, "book.title")}</h2>
          <p className="section__lead">{t(lang, "book.lead")}</p>
          <BookLink lang={lang} className="btn btn--solid">{t(lang, "cta.book")}</BookLink>
          <p className="cta__offer">{t(lang, "offer.long")}</p>
        </div>
      </section>

      <MobileBookBar lang={lang} />
    </>
  );
}
