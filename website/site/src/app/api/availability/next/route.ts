import type { NextRequest } from "next/server";
import { json, readChoice } from "@/lib/api";
import { getDb } from "@/lib/db";
import { loadOpenings } from "@/lib/openings";
import { clientIp, rateLimit } from "@/lib/rateLimit";

/** Nächste Tage mit freien Terminen: GET ?service=&stylist=any&lang= */
export function GET(req: NextRequest) {
  if (!rateLimit(`avail:${clientIp(req.headers)}`, 120, 60_000)) return json({ error: "tooMany" }, 429);
  const choice = readChoice(req.nextUrl.searchParams);
  if (!choice) return json({ error: "invalid" }, 400);
  return json(loadOpenings(getDb(), choice.service, choice.stylist, choice.lang));
}
