import type { NextRequest } from "next/server";
import { freeSlots } from "@/lib/availability";
import { json, readChoice } from "@/lib/api";
import { busyOn, getDb, listClosures } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { berlinNow, isDayKey } from "@/lib/time";

/** Freie Startzeiten eines Tages: GET ?service=&stylist=&date=YYYY-MM-DD */
export function GET(req: NextRequest) {
  if (!rateLimit(`avail:${clientIp(req.headers)}`, 120, 60_000)) return json({ error: "tooMany" }, 429);
  const params = req.nextUrl.searchParams;
  const choice = readChoice(params);
  const date = params.get("date");
  if (!choice || !isDayKey(date)) return json({ error: "invalid" }, 400);
  const db = getDb();
  const slots = freeSlots({ date, service: choice.service, choice: choice.stylist, closures: listClosures(db), busy: busyOn(db, date), now: berlinNow() });
  return json({ date, slots: slots.map((s) => s.time) });
}
