/**
 * Freie Termine berechnen: Öffnungszeiten, Arbeitstage, Fähigkeiten und
 * bereits gebuchte Termine je Friseur:in. Reine Funktionen, vollständig getestet.
 */
import { BOOKING_RULES, TEAM, type Service, type Stylist } from "./content";
import { dayInfo, type Closure } from "./schedule";
import { addDays, diffDays, toHHMM, toMin, weekday, type DayKey, type Now } from "./time";

export interface BusyBlock {
  stylistId: string;
  startMin: number;
  endMin: number;
}

/** "any" = egal wer */
export type StylistChoice = "any" | string;

export function skilledFor(service: Service, choice: StylistChoice): Stylist[] {
  return TEAM.filter((m) => m.skills.includes(service.cat) && (choice === "any" || m.id === choice));
}

export interface Slot {
  time: string;
  /** Wer zu dieser Zeit frei ist (in Team-Reihenfolge) */
  stylists: string[];
}

interface SlotInput {
  date: DayKey;
  service: Service;
  choice: StylistChoice;
  closures: Closure[];
  busy: BusyBlock[];
  now: Now;
}

export function freeSlots({ date, service, choice, closures, busy, now }: SlotInput): Slot[] {
  const ahead = diffDays(now.key, date);
  if (ahead < 0 || ahead > BOOKING_RULES.maxDaysAhead) return [];
  const info = dayInfo(date, closures);
  if (!info.hours) return [];
  const dow = weekday(date);
  const pool = skilledFor(service, choice).filter((m) => m.workdays.includes(dow));
  if (!pool.length) return [];

  const open = toMin(info.hours[0]);
  const close = toMin(info.hours[1]);
  const earliest = ahead === 0 ? now.minutes + BOOKING_RULES.leadMinutes : 0;
  const out: Slot[] = [];
  for (let start = open; start + service.duration <= close; start += BOOKING_RULES.slotStep) {
    if (start < earliest) continue;
    const end = start + service.duration;
    const free = pool
      .filter((m) => !busy.some((b) => b.stylistId === m.id && b.startMin < end && b.endMin > start))
      .map((m) => m.id);
    if (free.length) out.push({ time: toHHMM(start), stylists: free });
  }
  return out;
}

export type DayState =
  | { ok: true; special: string | null }
  | { ok: false; reason: "range" | "closed" | "off" | "full"; label: string | null };

/** Zustand eines Kalendertages für die Tagesauswahl */
export function dayState(input: SlotInput, lang: "de" | "en"): DayState {
  const ahead = diffDays(input.now.key, input.date);
  if (ahead < 0 || ahead > BOOKING_RULES.maxDaysAhead) return { ok: false, reason: "range", label: null };
  const info = dayInfo(input.date, input.closures);
  if (!info.hours) return { ok: false, reason: "closed", label: info.label?.[lang] ?? null };
  const dow = weekday(input.date);
  if (!skilledFor(input.service, input.choice).some((m) => m.workdays.includes(dow))) {
    return { ok: false, reason: "off", label: null };
  }
  if (!freeSlots(input).length) return { ok: false, reason: "full", label: null };
  return { ok: true, special: info.type === "special" ? `${info.label?.[lang] ?? ""} ${info.hours[0]}–${info.hours[1]}`.trim() : null };
}

/**
 * Bei „egal wer“: die Person mit der wenigsten gebuchten Zeit an diesem Tag,
 * bei Gleichstand in Team-Reihenfolge.
 */
export function pickStylist(free: string[], busy: BusyBlock[]): string | null {
  if (!free.length) return null;
  const load = (id: string) => busy.filter((b) => b.stylistId === id).reduce((sum, b) => sum + (b.endMin - b.startMin), 0);
  return [...free].sort((a, b) => load(a) - load(b))[0] ?? null;
}

export interface Price {
  /** alles in Cent, um Rundungsfehler zu vermeiden */
  priceCents: number;
  discountCents: number;
  totalCents: number;
}

export function priceFor(service: Service): Price {
  const priceCents = Math.round(service.price * 100);
  const discountCents = Math.round(priceCents * BOOKING_RULES.onlineDiscount);
  return { priceCents, discountCents, totalCents: priceCents - discountCents };
}

export interface Opening {
  time: string;
  stylist: string;
}
export interface OpeningDay {
  date: DayKey;
  /** Besonderer Tag (z. B. „Heiligabend 09:00–13:00“) */
  special: string | null;
  slots: Opening[];
  /** So viele freie Startzeiten gibt es an dem Tag insgesamt */
  total: number;
}

interface OpeningsInput {
  service: Service;
  choice: StylistChoice;
  closures: Closure[];
  /** Belegung je Tag */
  busyByDay: Map<DayKey, BusyBlock[]>;
  now: Now;
  lang: "de" | "en";
  /** So viele Tage mit freien Zeiten zurückgeben */
  days?: number;
  /** So viele Zeiten je Tag zeigen */
  perDay?: number;
  /** Mindestabstand der gezeigten Zeiten (Minuten), damit sie über den Tag verteilt sind */
  gap?: number;
  /** So weit voraus suchen (Tage) */
  horizon?: number;
}

/**
 * Die nächsten Tage mit freien Terminen: je Tag die früheste Zeit und weitere,
 * über den Tag verteilte Zeiten – jeweils mit der Person, die den Termin bekäme.
 */
export function nextOpenings({ service, choice, closures, busyByDay, now, lang, days = 4, perDay = 3, gap = 90, horizon = 21 }: OpeningsInput): OpeningDay[] {
  const out: OpeningDay[] = [];
  const last = Math.min(horizon, BOOKING_RULES.maxDaysAhead);
  for (let i = 0; i <= last && out.length < days; i++) {
    const date = addDays(now.key, i);
    const busy = busyByDay.get(date) ?? [];
    const free = freeSlots({ date, service, choice, closures, busy, now });
    if (!free.length) continue;
    const picked: Opening[] = [];
    let lastMin = -Infinity;
    for (const s of free) {
      if (picked.length >= perDay) break;
      const m = toMin(s.time);
      if (m - lastMin < gap) continue;
      picked.push({ time: s.time, stylist: pickStylist(s.stylists, busy)! });
      lastMin = m;
    }
    const info = dayInfo(date, closures);
    const special = info.type === "special" && info.hours ? `${info.label?.[lang] ?? ""} ${info.hours[0]}–${info.hours[1]}`.trim() : null;
    out.push({ date, special, slots: picked, total: free.length });
  }
  return out;
}
