import type { Lang } from "@/lib/content";
import { t } from "@/lib/i18n";
import { BookLink } from "./booking/BookLink";

/** Drehendes Siegel „Online buchen · 10 % sparen“ – ist zugleich ein Buchungs-Link */
export function Seal({ lang }: { lang: Lang }) {
  return (
    <BookLink lang={lang} className="seal" aria-label={t(lang, "offer")}>
      <svg viewBox="0 0 124 124" aria-hidden="true">
        <defs>
          <path id="seal-circle" d="M62,62 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
        </defs>
        <text>
          <textPath href="#seal-circle" textLength="287">{t(lang, "seal")}</textPath>
        </text>
      </svg>
      <span className="seal__core" aria-hidden="true">−10%</span>
    </BookLink>
  );
}
