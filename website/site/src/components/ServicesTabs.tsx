"use client";

import { useRef, useState } from "react";
import { CATEGORIES, SERVICES, type Lang } from "@/lib/content";
import { money, t } from "@/lib/i18n";
import { BookLink } from "./booking/BookLink";

const OUT_MS = 260;

/** Leistungen nach Kategorie, mit animiertem Wechsel (Zahl, Name und Liste) */
export function ServicesTabs({ lang }: { lang: Lang }) {
  const [active, setActive] = useState(0);
  const [phase, setPhase] = useState<"" | "is-switching" | "is-entering">("");
  const timer = useRef<number | undefined>(undefined);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (i: number, focus = false) => {
    if (focus) tabRefs.current[i]?.focus();
    if (i === active && !phase) return;
    window.clearTimeout(timer.current);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setActive(i); return; }
    setPhase("is-switching");
    timer.current = window.setTimeout(() => {
      setActive(i);
      setPhase("is-entering");
      requestAnimationFrame(() => requestAnimationFrame(() => setPhase("")));
    }, OUT_MS);
    tabRefs.current[i]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = CATEGORIES.length;
    const map: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (e.key in map) { e.preventDefault(); select((i + map[e.key]! + n) % n, true); }
    if (e.key === "Home") { e.preventDefault(); select(0, true); }
    if (e.key === "End") { e.preventDefault(); select(n - 1, true); }
  };

  const cat = CATEGORIES[active]!;
  const list = SERVICES.filter((s) => s.cat === cat.id);

  return (
    <div className={`svc-wrap ${phase}`}>
      <div className="svc-side">
        <div className="svc-index" aria-hidden="true"><span>{String(active + 1).padStart(2, "0")}</span></div>
        <p className="svc-catname" aria-hidden="true">{cat.name[lang]}</p>
        <div className="svc-tabs" role="tablist" aria-label={t(lang, "services.categories")} aria-orientation="vertical">
          {CATEGORIES.map((c, i) => (
            <button
              key={c.id}
              ref={(el) => { tabRefs.current[i] = el; }}
              type="button"
              role="tab"
              id={`svc-tab-${c.id}`}
              aria-selected={i === active}
              aria-controls="svc-panel"
              tabIndex={i === active ? 0 : -1}
              className="svc-tab"
              onClick={() => select(i)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <span className="svc-tab__num">{String(i + 1).padStart(2, "0")}</span>
              <span className="svc-tab__label">{c.name[lang]}</span>
              <span className="svc-tab__count">{SERVICES.filter((s) => s.cat === c.id).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div id="svc-panel" role="tabpanel" aria-labelledby={`svc-tab-${cat.id}`}>
        <ul className="svc-list">
          {list.map((s, i) => (
            <li className="svc" key={s.id} style={{ "--i": i } as React.CSSProperties}>
              <div>
                <h3 className="svc__name">{s.name[lang]}</h3>
                <p className="svc__desc">{s.desc[lang]}</p>
              </div>
              <span className="svc__dots" aria-hidden="true" />
              <div className="svc__meta">
                <span className="svc__dur">{s.duration} {t(lang, "services.min")}</span>
                <span className="svc__price">{s.from && <small>{t(lang, "services.from")} </small>}{money(lang, s.price)}</span>
              </div>
              <BookLink lang={lang} service={s.id} className="svc__book" aria-label={t(lang, "svc.book", { s: s.name[lang] })}>
                <span aria-hidden="true">+</span>
              </BookLink>
            </li>
          ))}
        </ul>
        <p className="walkin-note">{t(lang, "walkin")}</p>
      </div>
    </div>
  );
}
