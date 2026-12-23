"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CATEGORIES, QUICK_SERVICES, SERVICES, getService, getStylist, type Lang } from "@/lib/content";
import { priceFor } from "@/lib/availability";
import { longDate, weekdayName } from "@/lib/format";
import { money, t } from "@/lib/i18n";
import type { OpeningsData } from "@/lib/openings";
import { dateOf, diffDays } from "@/lib/time";
import { BookLink } from "./booking/BookLink";

const REFRESH_MS = 60_000;

const firstName = (id: string) => getStylist(id)?.name.split(" ")[0] ?? id;

/**
 * „Nächste freie Termine“: live aus dem Buchungskalender. Startet mit den Daten
 * vom Server, aktualisiert sich jede Minute (solange der Tab sichtbar ist)
 * und sofort nach einer Buchung auf dieser Seite.
 */
export function NextSlots({ lang, initial }: { lang: Lang; initial: OpeningsData }) {
  const [serviceId, setServiceId] = useState(initial.service);
  const [data, setData] = useState<OpeningsData>(initial);
  const [loading, setLoading] = useState(false);
  const [stale, setStale] = useState(false);
  const reqId = useRef(0);

  const load = useCallback(async (id: string) => {
    const mine = ++reqId.current;
    try {
      const qs = new URLSearchParams({ service: id, stylist: "any", lang });
      const res = await fetch(`/api/availability/next?${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as OpeningsData;
      if (mine !== reqId.current) return; // eine neuere Anfrage läuft schon
      setData(next);
      setStale(false);
    } catch {
      if (mine === reqId.current) setStale(true);
    } finally {
      if (mine === reqId.current) setLoading(false);
    }
  }, [lang]);

  const choose = (id: string) => {
    if (id === serviceId || !getService(id)) return;
    setServiceId(id);
    setLoading(true);
    void load(id);
  };

  // Regelmäßig aktualisieren, beim Zurückkehren in den Tab und nach einer Buchung
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void load(serviceId); };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("faden:booked", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("faden:booked", refresh);
    };
  }, [load, serviceId]);

  const service = getService(data.service)!;
  const isQuick = (QUICK_SERVICES as readonly string[]).includes(serviceId);

  const dayLabel = (date: string) => {
    const n = diffDays(data.today, date);
    if (n === 0) return t(lang, "nx.today");
    if (n === 1) return t(lang, "nx.tomorrow");
    return weekdayName(lang, dateOf(date).getUTCDay());
  };
  const dayDate = (date: string) =>
    new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(dateOf(date));

  return (
    <div className={`nx${loading ? " is-loading" : ""}`}>
      <div className="nx__bar">
        <div className="nx__chips" role="group" aria-label={t(lang, "nx.pick")}>
          {QUICK_SERVICES.map((id) => (
            <button key={id} type="button" className="chip" aria-pressed={serviceId === id} onClick={() => choose(id)}>
              {t(lang, `nx.q.${id}`)}
            </button>
          ))}
          <label className={`chip chip--select${isQuick ? "" : " is-active"}`}>
            <span className="visually-hidden">{t(lang, "nx.other")}</span>
            <select value={isQuick ? "" : serviceId} onChange={(e) => choose(e.target.value)}>
              <option value="" disabled>{t(lang, "nx.other")}</option>
              {CATEGORIES.map((c) => (
                <optgroup key={c.id} label={c.name[lang]}>
                  {SERVICES.filter((s) => s.cat === c.id).map((s) => <option key={s.id} value={s.id}>{s.name[lang]}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        <p className={`nx__live${stale ? " is-stale" : ""}`}>
          <span className="status-dot" aria-hidden="true" />
          {stale ? t(lang, "nx.stale") : t(lang, "nx.live", { t: data.asOf })}
        </p>
      </div>

      <p className="nx__cap">
        {t(lang, "nx.cap", {
          s: service.name[lang],
          m: String(service.duration),
          p: (service.from ? `${t(lang, "services.from")} ` : "") + money(lang, priceFor(service).totalCents / 100, true),
        })}
      </p>

      <div className="nx__body" aria-busy={loading}>
        {data.days.length ? (
          <ol className="nx__days" key={data.service}>
            {data.days.map((d, i) => {
              const more = d.total - d.slots.length;
              return (
                <li className="nx-day" key={d.date} style={{ "--i": i } as React.CSSProperties}>
                  <p className="nx-day__label">{dayLabel(d.date)}</p>
                  <p className="nx-day__date">{dayDate(d.date)}</p>
                  {d.special && <p className="nx-day__special">{d.special}</p>}
                  <ul className="nx-day__slots">
                    {d.slots.map((s) => (
                      <li key={s.time}>
                        <BookLink
                          lang={lang} className="nx-slot" service={data.service} stylist={s.stylist} date={d.date} time={s.time}
                          aria-label={t(lang, "nx.slot", { t: s.time, n: firstName(s.stylist), d: longDate(lang, d.date) })}
                        >
                          <span className="nx-slot__time">{s.time}</span>
                          <span className="nx-slot__who">{t(lang, "nx.with", { n: firstName(s.stylist) })}</span>
                          <span className="nx-slot__go" aria-hidden="true">→</span>
                        </BookLink>
                      </li>
                    ))}
                  </ul>
                  {more > 0 && (
                    <BookLink lang={lang} className="nx-day__more" service={data.service} date={d.date}>
                      {more === 1 ? t(lang, "nx.more1") : t(lang, "nx.more", { n: String(more) })}
                    </BookLink>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="nx__empty">
            <p>{t(lang, "nx.empty")}</p>
            <BookLink lang={lang} service={data.service} className="link-arrow">
              {t(lang, "nx.calendar")} <span aria-hidden="true">→</span>
            </BookLink>
          </div>
        )}
      </div>
      {/* Ansage für Screenreader nur beim Wechsel der Leistung, nicht bei jeder Aktualisierung */}
      <p className="visually-hidden" aria-live="polite">{loading ? "" : service.name[lang]}</p>
    </div>
  );
}
