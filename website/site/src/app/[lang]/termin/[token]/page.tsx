import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BookLink } from "@/components/booking/BookLink";
import { CancelBooking } from "@/components/booking/CancelBooking";
import { ReviewForm } from "@/components/booking/ReviewForm";
import { Stars } from "@/components/Stars";
import { CONTACT, getService, getStylist, type Lang } from "@/lib/content";
import { bookingCode } from "@/lib/api";
import { customerCancelCheck } from "@/lib/booking";
import { getBookingByToken, getDb, getReviewForBooking } from "@/lib/db";
import { longDate } from "@/lib/format";
import { money, t } from "@/lib/i18n";
import { authorName, reviewCheck } from "@/lib/reviews";
import { berlinNow, toHHMM } from "@/lib/time";

type Props = { params: Promise<{ lang: string; token: string }> };

// Geheimer Link: nie in Suchmaschinen, nie weitergeben
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return { title: t(lang === "en" ? "en" : "de", "mg.title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function ManagePage({ params }: Props) {
  const { lang: raw, token } = await params;
  const lang = raw as Lang;
  await connection();
  const db = getDb();
  const b = getBookingByToken(db, token);

  if (!b) notFound();
  const now = berlinNow();
  const review = getReviewForBooking(db, b.id);
  const canReview = reviewCheck(b, review, now) === "ok";

  const svc = getService(b.serviceId);
  const who = getStylist(b.stylistId);
  const check = customerCancelCheck(b, now);
  const from = svc?.from ? `${t(lang, "services.from")} ` : "";

  return (
    <div className="page">
      <p className="eyebrow">{t(lang, "mg.lead", { code: bookingCode(b.token) })}</p>
      <h1 className="page__title">{t(lang, "mg.title")}</h1>
      <div className="ticket">
        <span className={`ticket__status${b.status === "cancelled" ? " is-cancelled" : ""}`}>
          {t(lang, b.status === "cancelled" ? "mg.status.cancelled" : "mg.status.confirmed")}
        </span>
        <dl className="summary" style={{ marginTop: "1.4rem" }}>
          <div><dt>{t(lang, "mg.service")}</dt><dd>{svc?.name[lang] ?? b.serviceId}</dd></div>
          <div><dt>{t(lang, "mg.with")}</dt><dd>{who?.name ?? "–"}</dd></div>
          <div><dt>{t(lang, "mg.when")}</dt><dd>{longDate(lang, b.date, true)}, {toHHMM(b.startMin)}{lang === "de" ? " Uhr" : ""}</dd></div>
          <div className="is-total"><dt>{t(lang, "mg.price")}</dt><dd>{from}{money(lang, b.totalCents / 100, true)}</dd></div>
        </dl>
        {b.status === "confirmed" && check === "ok" && (
          <>
            <CancelBooking lang={lang} token={b.token} />
            <p className="ticket__msg">{t(lang, "mg.rule")}</p>
          </>
        )}
        {b.status === "confirmed" && check === "tooLate" && <p className="ticket__msg">{t(lang, "mg.tooLate", { phone: CONTACT.phone })}</p>}
        {b.status === "confirmed" && check === "past" && <p className="ticket__msg">{t(lang, "mg.past")}</p>}
        {b.status === "cancelled" && (
          <div className="ticket__actions">
            <BookLink lang={lang} className="btn btn--solid" service={b.serviceId}>{t(lang, "mg.newBooking")}</BookLink>
          </div>
        )}
      </div>
      {canReview && <ReviewForm lang={lang} token={b.token} author={authorName(b.name)} />}
      {review && (
        <div className="review-done" role="status">
          <p className="review-done__title">{t(lang, "rv.thanks")}</p>
          {review.status !== "hidden" && <p>{t(lang, review.status === "approved" ? "rv.live" : "rv.pending")}</p>}
          <div className="review-done__yours">
            <span className="sr-only">{t(lang, "rv.yours")}: </span>
            <Stars value={review.rating} label={t(lang, "rv.stars", { n: String(review.rating) })} />
            {review.text && <p>{review.text}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
