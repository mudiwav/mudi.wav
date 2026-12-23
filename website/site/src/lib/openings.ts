import "server-only";
import { nextOpenings, type OpeningDay, type StylistChoice } from "./availability";
import { BOOKING_RULES, type Lang, type Service } from "./content";
import { busyBetween, listClosures, type Db } from "./db";
import { addDays, berlinNow, type DayKey } from "./time";

export interface OpeningsData {
  service: string;
  stylist: StylistChoice;
  today: DayKey;
  /** Uhrzeit der Berechnung (Krefelder Zeit, HH:MM) */
  asOf: string;
  days: OpeningDay[];
}

const HORIZON = 21;

/** Nächste freie Termine für die Startseite (Server und API) */
export function loadOpenings(db: Db, service: Service, stylist: StylistChoice, lang: Lang): OpeningsData {
  const now = berlinNow();
  const horizon = Math.min(HORIZON, BOOKING_RULES.maxDaysAhead);
  const busyByDay = busyBetween(db, now.key, addDays(now.key, horizon));
  const days = nextOpenings({ service, choice: stylist, closures: listClosures(db), busyByDay, now, lang, horizon });
  const hh = String(Math.floor(now.minutes / 60)).padStart(2, "0");
  const mm = String(now.minutes % 60).padStart(2, "0");
  return { service: service.id, stylist, today: now.key, asOf: `${hh}:${mm}`, days };
}
