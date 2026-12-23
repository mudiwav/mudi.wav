/**
 * Freie Termine berechnen: Öffnungszeiten, Arbeitstage, Fähigkeiten und
 * bereits gebuchte Termine je Friseur:in. Reine Funktionen, vollständig getestet.
 */
import { BOOKING_RULES, TEAM, type Service, type Stylist } from "./content";
import { dayInfo, type Closure } from "./schedule";
import { diffDays, toHHMM, toMin, weekday, type DayKey, type Now } from "./time";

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
