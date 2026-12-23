"use client";

import { useState } from "react";
import { getService, getStylist, type Lang } from "@/lib/content";
import { money, t } from "@/lib/i18n";
import { LOOKS, LOOK_LENGTHS, lookNote, type LookLength } from "@/lib/looks";
import { BookLink } from "./booking/BookLink";
import { LookArt } from "./LookArt";

type Filter = "all" | LookLength;

/** Looks-Galerie mit Längen-Filter; jeder Look führt direkt in die passende Buchung */
export function Looks({ lang }: { lang: Lang }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [touched, setTouched] = useState(false);
  const list = LOOKS.filter((l) => filter === "all" || l.length === filter);
  const filters: Array<{ id: Filter; label: string; n: number }> = [
    { id: "all", label: t(lang, "lk.all"), n: LOOKS.length },
    ...LOOK_LENGTHS.map((x) => ({ id: x.id, label: x.name[lang], n: LOOKS.filter((l) => l.length === x.id).length })),
  ];

  return (
    <div className="looks">
      <div className="looks__filter" role="group" aria-label={t(lang, "lk.filter")}>
        {filters.map((x) => (
          <button
            key={x.id} type="button" className="chip" aria-pressed={filter === x.id}
            onClick={() => { setFilter(x.id); setTouched(true); }}
          >
            {x.label} <span className="chip__n">{x.n}</span>
          </button>
        ))}
      </div>
      <p className="visually-hidden" aria-live="polite">{touched ? t(lang, "lk.count", { n: String(list.length) }) : ""}</p>

      <ul className={`looks__grid${touched ? " is-filtered" : ""}`} key={filter}>
        {list.map((look, i) => {
          const svc = getService(look.service)!;
          const st = getStylist(look.stylist)!;
          const first = st.name.split(" ")[0]!;
          const num = String(LOOKS.indexOf(look) + 1).padStart(2, "0");
          const len = LOOK_LENGTHS.find((x) => x.id === look.length)!.name[lang];
          return (
            <li className="look" key={look.id} style={{ "--i": i } as React.CSSProperties}>
              <div className="look__art">
                <LookArt art={look.art} id={look.id} />
                <span className="look__num" aria-hidden="true">{num}</span>
                <span className="look__len">{len}</span>
              </div>
              <div className="look__body">
                <div className="look__head">
                  <h3 className="look__name">{look.name}</h3>
                  <p className="look__price">{svc.from && <small>{t(lang, "services.from")} </small>}{money(lang, svc.price)}</p>
                </div>
                <p className="look__desc">{look.desc[lang]}</p>
                <p className="look__meta">
                  {svc.name[lang]} · {svc.duration} {t(lang, "services.min")} · {t(lang, "lk.with", { n: first })}
                </p>
                <p className="look__care">
                  <span className="look__dots" aria-hidden="true">
                    {[1, 2, 3].map((k) => <i key={k} className={k <= look.care ? "on" : ""} />)}
                  </span>
                  {t(lang, "lk.care")}: {t(lang, `lk.care${look.care}`)}
                </p>
                <BookLink
                  lang={lang} className="look__book" service={look.service} stylist={look.stylist} look={look.id}
                  note={lookNote(look, lang)}
                  aria-label={t(lang, "lk.bookAria", { l: look.name, s: svc.name[lang], n: first })}
                >
                  {t(lang, "lk.book")} <span aria-hidden="true">→</span>
                </BookLink>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
