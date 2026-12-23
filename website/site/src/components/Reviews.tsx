import { getService, type Lang } from "@/lib/content";
import { getDb, listReviews, reviewStats } from "@/lib/db";
import { locale, t } from "@/lib/i18n";
import { Stars } from "./Stars";

const SHOWN = 3;

/** Freigegebene Bewertungen. Ohne Bewertungen erscheint der Bereich gar nicht. */
export function Reviews({ lang }: { lang: Lang }) {
  const db = getDb();
  const { count, average } = reviewStats(db);
  if (!count) return null;
  const items = listReviews(db, "approved", SHOWN);
  const avg = new Intl.NumberFormat(locale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(average);
  const month = new Intl.DateTimeFormat(locale(lang), { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <section className="section reviews" id="bewertungen" aria-labelledby="rv-title">
      <div className="reviews__head" data-reveal>
        <div>
          <p className="eyebrow">{t(lang, "rv.kicker")}</p>
          <h2 className="h2" id="rv-title">{t(lang, "rv.title")}</h2>
        </div>
        <div className="reviews__score">
          <strong>{avg}</strong>
          <div>
            <Stars value={average} label={t(lang, "rv.avg", { a: avg })} size={18} />
            <span>{count === 1 ? t(lang, "rv.one") : t(lang, "rv.many", { n: String(count) })}</span>
          </div>
        </div>
      </div>
      <ul className="reviews__list" data-reveal style={{ "--d": 1 } as React.CSSProperties}>
        {items.map((r) => (
          <li className="review" key={r.id}>
            <Stars value={r.rating} label={t(lang, "rv.stars", { n: String(r.rating) })} />
            {r.text && <blockquote className="review__text" lang={r.lang}>{r.text}</blockquote>}
            <p className="review__meta">
              <span className="review__author">{r.author}</span>
              <span>{getService(r.serviceId)?.name[lang] ?? ""} · {month.format(new Date(`${r.visitDate}T12:00:00Z`))}</span>
              <span className="review__verified">✓ {t(lang, "rv.verified")}</span>
            </p>
          </li>
        ))}
      </ul>
      <p className="reviews__note">{t(lang, "rv.note")}</p>
    </section>
  );
}
