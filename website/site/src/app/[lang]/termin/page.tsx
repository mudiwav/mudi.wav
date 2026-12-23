import type { Metadata } from "next";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { CONTACT, isLang, type Lang } from "@/lib/content";
import { t } from "@/lib/i18n";
import { getLook, lookNote } from "@/lib/looks";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l: Lang = isLang(lang) ? lang : "de";
  return pageMeta(l, "/termin", t(l, "page.booking"), t(l, "page.bookingLead"));
}

export default async function BookingPage({ params, searchParams }: Props) {
  const lang = (await params).lang as Lang;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const look = getLook(one(sp.look) ?? "");
  return (
    <div className="page page--wide">
      <p className="eyebrow">{t(lang, "offer")}</p>
      <h1 className="page__title">{t(lang, "page.booking")}</h1>
      <p className="page__lead">{t(lang, "page.bookingLead")}</p>
      <div className="booking-page">
        <BookingFlow
          lang={lang} initialService={one(sp.service)} initialStylist={one(sp.stylist)}
          initialDate={one(sp.date)} initialTime={one(sp.time)} initialNote={look ? lookNote(look, lang) : undefined}
        />
        <noscript><p className="notice" style={{ margin: "1.6rem" }}>{t(lang, "bk.noscript", { phone: CONTACT.phone })}</p></noscript>
      </div>
    </div>
  );
}
