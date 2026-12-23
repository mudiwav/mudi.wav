"use client";

import { useEffect, useState } from "react";
import { CONTACT, type Lang } from "@/lib/content";
import { t } from "@/lib/i18n";
import { BookLink } from "./booking/BookLink";
import { PhoneIcon } from "./Icons";

/**
 * Buchungsleiste am unteren Rand (nur Handy/Tablet, per CSS). Erscheint, sobald die
 * Buchen-Knöpfe des Einstiegs aus dem Bild sind, und verschwindet wieder, wenn ein
 * anderer Buchen-Bereich ([data-book-zone]) oder die Fußzeile sichtbar ist.
 */
export function MobileBookBar({ lang }: { lang: Lang }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.querySelector(".hero__actions");
    const zones = Array.from(document.querySelectorAll("[data-book-zone], .site-foot"));
    if (!hero || !("IntersectionObserver" in window)) return;
    let heroPassed = false;
    const inView = new Set<Element>();
    const update = () => setVisible(heroPassed && inView.size === 0);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) heroPassed = !e.isIntersecting && e.boundingClientRect.top < 0;
        else if (e.isIntersecting) inView.add(e.target);
        else inView.delete(e.target);
      }
      update();
    });
    io.observe(hero);
    zones.forEach((z) => io.observe(z));
    return () => io.disconnect();
  }, []);

  // Kopfzeilen-Knopf ausblenden, solange die Leiste sichtbar ist (nur auf schmalen Bildschirmen per CSS)
  useEffect(() => {
    document.documentElement.classList.toggle("mbar-on", visible);
    return () => document.documentElement.classList.remove("mbar-on");
  }, [visible]);

  return (
    <div className={`mbar${visible ? " is-visible" : ""}`} inert={!visible} aria-hidden={!visible}>
      <BookLink lang={lang} className="btn btn--solid mbar__book">
        {t(lang, "cta.book")} <span className="mbar__offer">−10&nbsp;%</span>
      </BookLink>
      <a className="mbar__call" href={CONTACT.phoneHref} aria-label={t(lang, "mbar.call", { p: CONTACT.phone })}>
        <PhoneIcon />
      </a>
    </div>
  );
}
