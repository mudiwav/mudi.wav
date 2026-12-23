"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/content";
import { href, switchLangPath, t } from "@/lib/i18n";
import { BookLink } from "./booking/BookLink";
import { GlobeIcon } from "./Icons";

interface Props {
  lang: Lang;
  statusSlot: React.ReactNode;
}

export function SiteHeader({ lang, statusSlot }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const home = href(lang, "/");
  // Auf Unterseiten zeigen die Abschnitts-Links auf die Startseite
  const anchor = (id: string) => (pathname === home ? `#${id}` : `${home}#${id}`);

  useEffect(() => {
    document.documentElement.classList.toggle("nav-open", open);
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); toggleRef.current?.focus(); }
      if (e.key === "Tab" && navRef.current) {
        // Fokus im offenen Menü halten
        const items = [toggleRef.current, ...Array.from(navRef.current.querySelectorAll<HTMLElement>("a"))].filter(Boolean) as HTMLElement[];
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Nach einem Seitenwechsel ist das Menü zu (Anpassung während des Renderns statt Effekt)
  const [navPath, setNavPath] = useState(pathname);
  if (navPath !== pathname) {
    setNavPath(pathname);
    setOpen(false);
  }

  const close = () => setOpen(false);
  const other: Lang = lang === "de" ? "en" : "de";

  return (
    <>
      <div className="topbar">
        {statusSlot}
        <span className="topbar__addr">Samtgasse 7 · 47798 Krefeld</span>
        <Link className="lang-btn" href={switchLangPath(pathname, other)} hrefLang={other} lang={other} aria-label={t(lang, "lang.switch")}>
          <GlobeIcon />
          {t(lang, "lang.short")}
        </Link>
      </div>
      <header className="site-head">
        <Link className="logo" href={home} aria-label={t(lang, "nav.home")}>
          <span className="logo__word">FADEN</span>
          <span className="logo__sub">Krefeld</span>
        </Link>
        <BookLink lang={lang} className="btn btn--line head-book">{t(lang, "cta.book")}</BookLink>
        <button
          ref={toggleRef}
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((o) => !o)}
        >
          <span data-nav-label>{open ? t(lang, "nav.close") : t(lang, "nav.menu")}</span>
          <i aria-hidden="true" />
          <span className="visually-hidden">{open ? t(lang, "nav.close") : t(lang, "nav.menu")}</span>
        </button>
        <nav id="site-nav" ref={navRef} className="site-nav" aria-label={t(lang, "nav.main")}>
          <a href={anchor("leistungen")} onClick={close}>{t(lang, "nav.services")}</a>
          <a href={anchor("looks")} onClick={close}>{t(lang, "nav.looks")}</a>
          <a href={anchor("team")} onClick={close}>{t(lang, "nav.team")}</a>
          <a href={anchor("zeiten")} onClick={close}>{t(lang, "nav.hours")}</a>
          <a href={anchor("kontakt")} onClick={close}>{t(lang, "nav.contact")}</a>
          <BookLink lang={lang} className="btn btn--solid site-nav__cta" onClick={close}>{t(lang, "cta.book")}</BookLink>
        </nav>
      </header>
    </>
  );
}
