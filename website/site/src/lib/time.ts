/**
 * Datums- und Zeitfunktionen. Kalendertage werden als "YYYY-MM-DD" (DayKey) behandelt,
 * intern als UTC-Mitternacht, damit Sommer-/Winterzeit nichts verschiebt.
 * Die „aktuelle“ Zeit ist immer die in Krefeld (Europe/Berlin).
 */
export type DayKey = string;

export const TZ = "Europe/Berlin";
const DAY_MS = 86_400_000;

export const pad = (n: number) => String(n).padStart(2, "0");
export const keyOf = (d: Date): DayKey => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const dateOf = (key: DayKey): Date => {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
export const addDays = (key: DayKey, n: number): DayKey => keyOf(new Date(dateOf(key).getTime() + n * DAY_MS));
export const diffDays = (a: DayKey, b: DayKey) => Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / DAY_MS);
export const weekday = (key: DayKey) => dateOf(key).getUTCDay();
export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
};
export const toHHMM = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

export const isDayKey = (v: unknown): v is DayKey =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && keyOf(dateOf(v)) === v;
export const isHHMM = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export interface Now {
  key: DayKey;
  minutes: number;
}

/** Aktuelle Zeit in Krefeld, egal in welcher Zeitzone Server oder Besucher sind */
export function berlinNow(at: Date = new Date()): Now {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(at).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return { key: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Krefelder Ortszeit (Tag + Minuten) als echter Zeitpunkt – berücksichtigt Sommer-/Winterzeit */
export function berlinToUtc(key: DayKey, minutes: number): Date {
  const naive = dateOf(key).getTime() + minutes * 60_000;
  for (const offset of [60, 120]) {
    const d = new Date(naive - offset * 60_000);
    const back = berlinNow(d);
    if (back.key === key && back.minutes === minutes) return d;
  }
  return new Date(naive - 60 * 60_000); // nicht existierende Zeit bei Zeitumstellung
}

/** Ostersonntag nach dem anonymen gregorianischen Algorithmus */
export function easter(y: number): DayKey {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${pad(month)}-${pad(day)}`;
}

export type HolidayId =
  | "neujahr" | "karfreitag" | "ostermontag" | "maifeiertag" | "himmelfahrt" | "pfingstmontag"
  | "fronleichnam" | "einheit" | "allerheiligen" | "weihnacht1" | "weihnacht2";

export const HOLIDAY_NAMES: Record<HolidayId, { de: string; en: string }> = {
  neujahr: { de: "Neujahr", en: "New Year's Day" },
  karfreitag: { de: "Karfreitag", en: "Good Friday" },
  ostermontag: { de: "Ostermontag", en: "Easter Monday" },
  maifeiertag: { de: "Tag der Arbeit", en: "Labour Day" },
  himmelfahrt: { de: "Christi Himmelfahrt", en: "Ascension Day" },
  pfingstmontag: { de: "Pfingstmontag", en: "Whit Monday" },
  fronleichnam: { de: "Fronleichnam", en: "Corpus Christi" },
  einheit: { de: "Tag der Deutschen Einheit", en: "German Unity Day" },
  allerheiligen: { de: "Allerheiligen", en: "All Saints' Day" },
  weihnacht1: { de: "1. Weihnachtstag", en: "Christmas Day" },
  weihnacht2: { de: "2. Weihnachtstag", en: "Boxing Day" },
};

const holidayCache = new Map<number, Map<DayKey, HolidayId>>();

/** Gesetzliche Feiertage in Nordrhein-Westfalen */
export function holidaysNRW(y: number): Map<DayKey, HolidayId> {
  const cached = holidayCache.get(y);
  if (cached) return cached;
  const e = easter(y);
  const map = new Map<DayKey, HolidayId>([
    [`${y}-01-01`, "neujahr"],
    [addDays(e, -2), "karfreitag"],
    [addDays(e, 1), "ostermontag"],
    [`${y}-05-01`, "maifeiertag"],
    [addDays(e, 39), "himmelfahrt"],
    [addDays(e, 50), "pfingstmontag"],
    [addDays(e, 60), "fronleichnam"],
    [`${y}-10-03`, "einheit"],
    [`${y}-11-01`, "allerheiligen"],
    [`${y}-12-25`, "weihnacht1"],
    [`${y}-12-26`, "weihnacht2"],
  ]);
  holidayCache.set(y, map);
  return map;
}
