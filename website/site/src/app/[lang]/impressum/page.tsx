import type { Metadata } from "next";
import { CONTACT, isLang, type Lang } from "@/lib/content";
import { t } from "@/lib/i18n";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l: Lang = isLang(lang) ? lang : "de";
  return pageMeta(l, "/impressum", t(l, "footer.imprint"));
}

export default async function Imprint({ params }: Props) {
  const lang = (await params).lang as Lang;
  const de = lang === "de";
  return (
    <div className="page">
      <p className="eyebrow">FADEN</p>
      <h1 className="page__title">{t(lang, "footer.imprint")}</h1>
      <div className="prose">
        <p className="notice">{t(lang, "legal.placeholder")}</p>
        <h2>{de ? "Angaben gemäß § 5 DDG" : "Information pursuant to § 5 DDG"}</h2>
        <p>
          FADEN · {de ? "Salon für Haar" : "Hair salon"}<br />
          [{de ? "Name der Inhaberin / des Inhabers" : "Owner's name"}]<br />
          {CONTACT.street}<br />
          {CONTACT.zip} {CONTACT.city}
        </p>
        <h2>{de ? "Kontakt" : "Contact"}</h2>
        <p>
          {de ? "Telefon" : "Phone"}: {CONTACT.phone}<br />
          E-Mail: {CONTACT.email}
        </p>
        <h2>{de ? "Umsatzsteuer-ID" : "VAT ID"}</h2>
        <p>[{de ? "USt-IdNr. gemäß § 27a UStG" : "VAT ID according to § 27a UStG"}]</p>
        <h2>{de ? "Berufsrechtliche Angaben" : "Professional information"}</h2>
        <p>[{de ? "Eintragung in die Handwerksrolle, zuständige Handwerkskammer" : "Entry in the trade register, responsible chamber of crafts"}]</p>
        <h2>{de ? "Verbraucherstreitbeilegung" : "Consumer dispute resolution"}</h2>
        <p>[{de ? "Hinweis zur Teilnahme an Streitbeilegungsverfahren" : "Statement on participation in dispute resolution"}]</p>
      </div>
    </div>
  );
}
