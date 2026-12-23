import type { Metadata } from "next";
import { isLang, type Lang } from "@/lib/content";
import { t } from "@/lib/i18n";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l: Lang = isLang(lang) ? lang : "de";
  return pageMeta(l, "/datenschutz", t(l, "footer.privacy"));
}

const DE: Array<[string, string]> = [
  ["Verantwortliche Stelle", "[Name und Anschrift der verantwortlichen Stelle]"],
  ["Online-Terminbuchung", "Für die Terminvergabe speichern wir Name, E-Mail-Adresse, Telefonnummer, gewählte Leistung, Termin und deine optionale Anmerkung. Grundlage ist die Durchführung vorvertraglicher Maßnahmen bzw. des Vertrags (Art. 6 Abs. 1 lit. b DSGVO). [Speicherdauer festlegen.]"],
  ["Bewertungen", "Nach einem Termin kannst du über deinen persönlichen Termin-Link freiwillig eine Bewertung abgeben. Wir speichern Sterne, deinen Text, Leistung und Datum des Termins. Veröffentlicht wird sie nur mit deiner Einwilligung (Art. 6 Abs. 1 lit. a DSGVO) und nur mit Vornamen und dem ersten Buchstaben des Nachnamens. Du kannst die Einwilligung jederzeit widerrufen; dann nehmen wir die Bewertung von der Website."],
  ["Server-Logdaten", "[Angaben zum Hosting und zu technisch notwendigen Protokolldaten]"],
  ["Cookies & Tracking", "Diese Seite verwendet keine Tracking- oder Werbe-Cookies und bindet keine externen Schriften oder Karten ein. Die Spracheinstellung steckt nur in der Adresse (/en)."],
  ["Deine Rechte", "[Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch, Datenübertragbarkeit, Beschwerderecht bei der Aufsichtsbehörde]"],
];
const EN: Array<[string, string]> = [
  ["Controller", "[Name and address of the controller]"],
  ["Online booking", "To schedule your appointment we store your name, email address, phone number, chosen service, time and your optional note. Legal basis: performance of a contract or pre-contractual steps (Art. 6(1)(b) GDPR). [Define retention period.]"],
  ["Reviews", "After an appointment you can voluntarily leave a review via your personal booking link. We store the stars, your text, the service and the date of the appointment. It is published only with your consent (Art. 6(1)(a) GDPR) and only with your first name and the initial of your last name. You can withdraw consent at any time; we then remove the review from the website."],
  ["Server logs", "[Details on hosting and technically required log data]"],
  ["Cookies & tracking", "This site uses no tracking or advertising cookies and loads no external fonts or maps. The language setting lives only in the address (/en)."],
  ["Your rights", "[Access, rectification, erasure, restriction, objection, portability, right to lodge a complaint]"],
];

export default async function Privacy({ params }: Props) {
  const lang = (await params).lang as Lang;
  return (
    <div className="page">
      <p className="eyebrow">FADEN</p>
      <h1 className="page__title">{t(lang, "footer.privacy")}</h1>
      <div className="prose">
        <p className="notice">{t(lang, "legal.placeholder")}</p>
        {(lang === "de" ? DE : EN).map(([h, p]) => (
          <section key={h} style={{ display: "grid", gap: ".6rem" }}>
            <h2>{h}</h2>
            <p>{p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
