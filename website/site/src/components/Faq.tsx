import { CONTACT, type Lang } from "@/lib/content";
import { faqs } from "@/lib/faq";
import { t } from "@/lib/i18n";

/**
 * Häufige Fragen als native Aufklapp-Liste (<details>): funktioniert ohne JavaScript,
 * mit Tastatur und Screenreader. Es ist immer nur eine Antwort offen.
 */
export function Faq({ lang }: { lang: Lang }) {
  const items = faqs(lang);
  return (
    <section className="section faq" id="fragen" aria-labelledby="faq-title">
      <div className="section__head faq__head" data-reveal>
        <p className="eyebrow">{t(lang, "faq.kicker")}</p>
        <h2 className="h2" id="faq-title">{t(lang, "faq.title")}</h2>
        <p className="section__lead">{t(lang, "faq.lead")}</p>
        <p className="faq__more">{t(lang, "faq.more")}</p>
        <p className="faq__contact">
          <a href={CONTACT.phoneHref}>{CONTACT.phone}</a>
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
        </p>
      </div>
      <div className="faq__list" data-reveal style={{ "--d": 1 } as React.CSSProperties}>
        {items.map((f, i) => (
          <details className="faq__item" name="faq" key={f.id} id={`frage-${f.id}`} open={i === 0}>
            <summary className="faq__q">
              <span>{f.q}</span>
              <span className="faq__icon" aria-hidden="true" />
            </summary>
            <p className="faq__a">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Strukturierte Daten für Suchmaschinen (schema.org FAQPage) */
export function faqJsonLd(lang: Lang) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs(lang).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
