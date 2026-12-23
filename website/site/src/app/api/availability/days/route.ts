import type { NextRequest } from "next/server";
import { BOOKING_RULES } from "@/lib/content";
import { dayState } from "@/lib/availability";
import { json, readChoice } from "@/lib/api";
import { busyBetween, getDb, listClosures } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { addDays, berlinNow, diffDays } from "@/lib/time";

/** Zustand aller Tage eines Monats: GET ?service=&stylist=&month=YYYY-MM */
export function GET(req: NextRequest) {
  if (!rateLimit(`avail:${clientIp(req.headers)}`, 120, 60_000)) return json({ error: "tooMany" }, 429);
  const params = req.nextUrl.searchParams;
  const choice = readChoice(params);
  const month = params.get("month") ?? "";
  if (!choice || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: "invalid" }, 400);

  const now = berlinNow();
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number) as [number, number];
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = addDays(first, daysInMonth - 1);
  const maxKey = addDays(now.key, BOOKING_RULES.maxDaysAhead);
  if (diffDays(now.key, last) < 0 || diffDays(maxKey, first) > 0) return json({ error: "range" }, 400);

  const db = getDb();
  const closures = listClosures(db);
  const busy = busyBetween(db, first, last);
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const date = addDays(first, i);
    return { date, ...dayState({ date, service: choice.service, choice: choice.stylist, closures, busy: busy.get(date) ?? [], now }, choice.lang) };
  });
  return json({ today: now.key, maxDate: maxKey, days });
}
