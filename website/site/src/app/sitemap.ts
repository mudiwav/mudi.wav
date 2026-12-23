import type { MetadataRoute } from "next";
import { href } from "@/lib/i18n";
import { siteOrigin } from "@/lib/seo";

const PAGES = ["/", "/termin", "/impressum", "/datenschutz"];

export default function sitemap(): MetadataRoute.Sitemap {
  const o = siteOrigin();
  return PAGES.map((p) => ({
    url: o + href("de", p),
    alternates: { languages: { de: o + href("de", p), en: o + href("en", p) } },
  }));
}
