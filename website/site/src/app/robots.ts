import type { MetadataRoute } from "next";
import { indexable, siteOrigin } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  if (!indexable()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/termin/", "/en/termin/"] },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
