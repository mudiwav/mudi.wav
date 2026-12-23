import Link from "next/link";
import type { Lang } from "@/lib/content";
import { href, t } from "@/lib/i18n";

export function SiteFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="site-foot">
      <div className="site-foot__brand">
        <span className="logo__word">FADEN</span>
        <span>{t(lang, "tagline")}</span>
      </div>
      <p className="site-foot__demo">{t(lang, "footer.demo")}</p>
      <nav className="site-foot__links" aria-label="Footer">
        <Link href={`${href(lang, "/")}#fragen`}>{t(lang, "faq.title")}</Link>
        <Link href={href(lang, "/termin")}>{t(lang, "page.booking")}</Link>
        <Link href={href(lang, "/impressum")}>{t(lang, "footer.imprint")}</Link>
        <Link href={href(lang, "/datenschutz")}>{t(lang, "footer.privacy")}</Link>
      </nav>
    </footer>
  );
}
