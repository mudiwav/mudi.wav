import type { Metadata } from "next";
import type { Lang } from "./content";
import { href, t } from "./i18n";

export const indexable = () => process.env.SITE_INDEXABLE === "true";
export const siteOrigin = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** Metadaten je Seite: Titel, Beschreibung, kanonische Adresse und Sprachvarianten */
export function pageMeta(lang: Lang, path: string, title?: string, description?: string): Metadata {
  return {
    title: title ?? { absolute: t(lang, "meta.title") },
    description: description ?? t(lang, "meta.description"),
    alternates: {
      canonical: href(lang, path),
      languages: { de: href("de", path), en: href("en", path), "x-default": href("de", path) },
    },
    openGraph: {
      type: "website",
      locale: lang === "de" ? "de_DE" : "en_GB",
      siteName: "FADEN",
      title: title ? `${title} · FADEN` : t(lang, "meta.title"),
      description: description ?? t(lang, "meta.description"),
      url: href(lang, path),
    },
  };
}
