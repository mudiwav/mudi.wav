/**
 * Öffnungszeiten eines Tages: Feiertage, Schließtage/Sonderzeiten aus dem Admin-Bereich
 * und die regulären Wochenzeiten. Läuft auf Server und Client (keine Node-Abhängigkeiten).
 */
import { WEEKLY_HOURS, type Lang } from "./content";
import { addDays, dateOf, holidaysNRW, HOLIDAY_NAMES, toMin, weekday, type DayKey, type Now } from "./time";

/** Schließtag/Urlaub (open = null) oder verkürzte/abweichende Öffnungszeit */
export interface Closure {
  id: number;
  from: DayKey;
  to: DayKey;
  open: string | null;
  close: string | null;
  labelDe: string;
  labelEn: string;
}

export type DayType = "open" | "special" | "closure" | "holiday" | "rest";

export interface DayInfo {
  hours: [string, string] | null;
  type: DayType;
  label: { de: string; en: string } | null;
}

export function dayInfo(key: DayKey, closures: Closure[]): DayInfo {
  // Einträge des Inhabers haben Vorrang (z. B. Betriebsferien über Neujahr)
  const c = closures.find((x) => key >= x.from && key <= x.to);
  if (c) {
    const label = { de: c.labelDe, en: c.labelEn || c.labelDe };
    return c.open && c.close ? { hours: [c.open, c.close], type: "special", label } : { hours: null, type: "closure", label };
  }
  const hol = holidaysNRW(dateOf(key).getUTCFullYear()).get(key);
  if (hol) return { hours: null, type: "holiday", label: HOLIDAY_NAMES[hol] };
  const h = WEEKLY_HOURS[weekday(key)] ?? null;
  return { hours: h, type: h ? "open" : "rest", label: null };
}

export interface Status {
  open: boolean;
  /** bei open: Schließzeit; sonst nächste Öffnung */
  time: string | null;
  /** Tage bis zur nächsten Öffnung (0 = heute) */
  inDays: number | null;
  nextKey: DayKey | null;
}

export function openStatus(now: Now, closures: Closure[]): Status {
  const today = dayInfo(now.key, closures);
  if (today.hours && now.minutes >= toMin(today.hours[0]) && now.minutes < toMin(today.hours[1])) {
    return { open: true, time: today.hours[1], inDays: 0, nextKey: now.key };
  }
  for (let i = 0; i < 60; i++) {
    const k = addDays(now.key, i);
    const di = dayInfo(k, closures);
    if (!di.hours) continue;
    if (i === 0 && now.minutes >= toMin(di.hours[0])) continue;
    return { open: false, time: di.hours[0], inDays: i, nextKey: k };
  }
  return { open: false, time: null, inDays: null, nextKey: null };
}

export interface SpecialDay {
  from: DayKey;
  to: DayKey | null;
  label: string;
  hours: [string, string] | null;
}

/** Abweichende Tage der nächsten Wochen (für die Öffnungszeiten-Übersicht) */
export function upcomingSpecialDays(fromKey: DayKey, closures: Closure[], lang: Lang, days = 42): SpecialDay[] {
  const out: SpecialDay[] = [];
  let i = 0;
  while (i < days) {
    const k = addDays(fromKey, i);
    const info = dayInfo(k, closures);
    const regular = WEEKLY_HOURS[weekday(k)];
    if (info.type === "closure") {
      // zusammenhängende Schließtage mit gleichem Namen als Zeitraum zeigen
      let j = i;
      while (j + 1 < days + 120) {
        const next = dayInfo(addDays(fromKey, j + 1), closures);
        if (next.type !== "closure" || next.label?.de !== info.label?.de) break;
        j++;
      }
      out.push({ from: k, to: j > i ? addDays(fromKey, j) : null, label: info.label?.[lang] ?? "", hours: null });
      i = j + 1;
      continue;
    }
    if ((info.type === "holiday" && regular) || info.type === "special") {
      out.push({ from: k, to: null, label: info.label?.[lang] ?? "", hours: info.hours });
    }
    i++;
  }
  return out;
}
