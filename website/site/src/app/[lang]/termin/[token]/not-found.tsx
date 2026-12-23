"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookLink } from "@/components/booking/BookLink";
import { t } from "@/lib/i18n";

export default function BookingNotFound() {
  const lang = usePathname()?.startsWith("/en") ? "en" : "de";
  return (
    <div className="page">
      <p className="eyebrow">{t(lang, "mg.title")}</p>
      <h1 className="page__title">{t(lang, "mg.notFound")}</h1>
      <div className="ticket__actions">
        <BookLink lang={lang} className="btn btn--solid">{t(lang, "mg.newBooking")}</BookLink>
        <Link className="link-arrow" href={lang === "en" ? "/en" : "/"}>{t(lang, "nf.home")}</Link>
      </div>
    </div>
  );
}
