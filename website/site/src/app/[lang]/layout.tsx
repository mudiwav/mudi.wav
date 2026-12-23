import { ViewTransition } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import "../globals.css";
import { BookingProvider } from "@/components/booking/BookingProvider";
import { LiveStatus } from "@/components/LiveStatus";
import { SiteEffects } from "@/components/SiteEffects";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { isLang, LANGS, type Lang } from "@/lib/content";
import { getDb, listClosures } from "@/lib/db";
import { statusText } from "@/lib/format";
import { t } from "@/lib/i18n";
import { openStatus } from "@/lib/schedule";
import { indexable, siteOrigin } from "@/lib/seo";
import { berlinNow } from "@/lib/time";
import { fontVars } from "@/lib/fonts";

export const dynamicParams = false;
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export const viewport: Viewport = { themeColor: "#100f0d", colorScheme: "dark" };

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const l: Lang = isLang(lang) ? lang : "de";
  return {
    metadataBase: new URL(siteOrigin()),
    title: { default: t(l, "meta.title"), template: "%s · FADEN" },
    description: t(l, "meta.description"),
    robots: indexable() ? { index: true, follow: true } : { index: false, follow: false },
    formatDetection: { telephone: false },
  };
}

export default async function LangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  await connection(); // immer frisch: Öffnungsstatus und Schließtage
  const closures = listClosures(getDb());
  const status = openStatus(berlinNow(), closures);

  return (
    <html lang={lang} className={fontVars}>
      <body>
        <a className="skip" href="#main">{t(lang, "skip")}</a>
        <div className="progress" aria-hidden="true" />
        <BookingProvider lang={lang}>
          <SiteHeader
            lang={lang}
            statusSlot={<LiveStatus lang={lang} closures={closures} initialText={statusText(lang, status)} initialOpen={status.open} />}
          />
          {/* weicher Übergang beim Seitenwechsel (View Transitions; ohne Browser-Unterstützung normal) */}
          <ViewTransition update="page" default="none">
            <main id="main">{children}</main>
          </ViewTransition>
          <SiteFooter lang={lang} />
        </BookingProvider>
        <SiteEffects />
      </body>
    </html>
  );
}
