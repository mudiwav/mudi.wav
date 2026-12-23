/** Formatierungen, die Server und Browser gleich ausgeben */
import type { Lang } from "./content";
import { locale, t } from "./i18n";
import type { Status } from "./schedule";
import { dateOf, type DayKey } from "./time";

export function shortDate(lang: Lang, key: DayKey) {
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: "short", day: "numeric", month: lang === "de" ? "numeric" : "short", timeZone: "UTC",
  }).format(dateOf(key));
}

export function longDate(lang: Lang, key: DayKey, withYear = false) {
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC",
  }).format(dateOf(key));
}

export function weekdayName(lang: Lang, dow: number, style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat(locale(lang), { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + dow)));
}

export function statusText(lang: Lang, s: Status): string {
  if (s.open && s.time) return t(lang, "status.open", { t: s.time });
  if (s.time === null || s.inDays === null || !s.nextKey) return "";
  const d = s.inDays === 0 ? t(lang, "status.today") : s.inDays === 1 ? t(lang, "status.tomorrow") : shortDate(lang, s.nextKey);
  return t(lang, "status.closed", { d, t: s.time });
}
