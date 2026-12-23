"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Threads } from "@/components/Threads";
import { t } from "@/lib/i18n";

export default function NotFound() {
  const lang = usePathname()?.startsWith("/en") ? "en" : "de";
  return (
    <div className="page" style={{ position: "relative", textAlign: "center", minHeight: "60vh", display: "grid", placeContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, color: "var(--accent)", opacity: 0.25, pointerEvents: "none" }}>
        <Threads count={14} seed={404} fit="none" />
      </div>
      <p className="eyebrow" style={{ justifyContent: "center", position: "relative" }}>404</p>
      <h1 className="page__title" style={{ position: "relative" }}>{t(lang, "nf.title")}</h1>
      <p className="page__lead" style={{ marginInline: "auto", position: "relative" }}>{t(lang, "nf.text")}</p>
      <p style={{ marginTop: "2rem", position: "relative" }}>
        <Link className="btn btn--line" href={lang === "en" ? "/en" : "/"}>{t(lang, "nf.home")}</Link>
      </p>
    </div>
  );
}
