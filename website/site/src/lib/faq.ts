/**
 * Häufige Fragen. Zahlen und Preise kommen aus content.ts, damit die Antworten
 * immer zu den echten Buchungsregeln passen.
 */
import { BOOKING_RULES, CONTACT, getService, type Lang } from "./content";
import { money, t } from "./i18n";

export interface Faq {
  id: string;
  q: string;
  a: string;
}

export function faqs(lang: Lang): Faq[] {
  const r = BOOKING_RULES;
  const pct = Math.round(r.onlineDiscount * 100);
  const weeks = Math.round(r.maxDaysAhead / 7);
  const leadH = r.leadMinutes / 60;
  const kids = getService("kinder");
  const kidsPrice = kids ? money(lang, kids.price) : "";
  const tel = CONTACT.phone;
  // Beschriftungen genau wie auf der Seite
  const any = t(lang, "bk.any");
  const view = t(lang, "bk.manage");

  if (lang === "en") {
    return [
      { id: "rabatt", q: `How do I get the ${pct}\u00a0% online discount?`,
        a: `Just book here on the website. The ${pct}\u00a0% is deducted automatically and shown in the summary before you confirm. It applies to every service – for “from” prices also to the final price we agree with you.` },
      { id: "vorlauf", q: "How far ahead – and how last-minute – can I book?",
        a: `Online up to ${weeks} weeks ahead and until ${leadH} hours before the appointment. Need something sooner? Give us a call on ${tel} – if a chair is free, we'll make it work.` },
      { id: "storno", q: "Can I cancel or move my appointment?",
        a: `Yes, online up to ${r.cancelHours} hours beforehand via “${view}”, free of charge. To move it, cancel and simply book the new time. Within ${r.cancelHours} hours, please call us on ${tel}.` },
      { id: "spontan", q: "Can I come without an appointment?",
        a: "Of course. If a chair is free, you're next. With a booking you skip the wait – and save the online discount." },
      { id: "egal", q: `Who cuts my hair if I choose “${any}”?`,
        a: "Someone from the team who can do your service at that time. We spread bookings evenly so nobody is rushed. You can always pick a person instead." },
      { id: "ab", q: "What does “from” mean in the price list?",
        a: "Colour and updos depend on length and effort. We agree the final price with you before we start – no surprises at the till." },
      { id: "kinder", q: "Do you cut children's hair?",
        a: `Yes – kids' cuts up to age 12 cost ${kidsPrice}. Teens book the regular women's or men's cut.` },
      { id: "spaet", q: "What if I'm running late?",
        a: `Give us a quick call on ${tel}. A few minutes are usually fine; if it gets tight, we'll shorten the service or find a new time together.` },
    ];
  }
  return [
    { id: "rabatt", q: `Wie bekomme ich die ${pct}\u00a0% Online-Rabatt?`,
      a: `Einfach hier auf der Website buchen. Die ${pct}\u00a0% werden automatisch abgezogen und stehen in der Übersicht, bevor du bestätigst. Das gilt für alle Leistungen – bei „ab“-Preisen auch für den Endpreis, den wir mit dir absprechen.` },
    { id: "vorlauf", q: "Wie weit im Voraus – und wie kurzfristig – kann ich buchen?",
      a: `Online bis zu ${weeks} Wochen im Voraus und bis ${leadH} Stunden vor dem Termin. Du brauchst es schneller? Ruf uns an unter ${tel} – wenn ein Platz frei ist, klappt das.` },
    { id: "storno", q: "Kann ich meinen Termin absagen oder verschieben?",
      a: `Ja, online bis ${r.cancelHours} Stunden vorher über „${view}“, kostenlos. Zum Verschieben stornierst du und buchst einfach die neue Zeit. Innerhalb von ${r.cancelHours} Stunden ruf bitte kurz an: ${tel}.` },
    { id: "spontan", q: "Kann ich auch ohne Termin kommen?",
      a: "Klar. Wenn ein Platz frei ist, bist du dran. Mit Termin sparst du dir das Warten – und den Online-Rabatt bekommst du obendrauf." },
    { id: "egal", q: `Wer schneidet, wenn ich „${any}“ wähle?`,
      a: "Jemand aus dem Team, der deine Leistung zu der Zeit machen kann. Wir verteilen die Termine gleichmäßig, damit niemand hetzen muss. Du kannst aber jederzeit eine Person auswählen." },
    { id: "ab", q: "Was bedeutet „ab“ in der Preisliste?",
      a: "Farbe und Hochsteckfrisuren hängen von Länge und Aufwand ab. Den Endpreis besprechen wir mit dir, bevor wir anfangen – keine Überraschung an der Kasse." },
    { id: "kinder", q: "Schneidet ihr auch Kinder?",
      a: `Ja – Kinder bis 12 Jahre zahlen ${kidsPrice}. Ab 13 buchst du den normalen Damen- oder Herrenschnitt.` },
    { id: "spaet", q: "Was passiert, wenn ich mich verspäte?",
      a: `Ruf kurz an: ${tel}. Ein paar Minuten sind meist kein Problem; wird es knapp, kürzen wir die Leistung oder suchen gemeinsam eine neue Zeit.` },
  ];
}
