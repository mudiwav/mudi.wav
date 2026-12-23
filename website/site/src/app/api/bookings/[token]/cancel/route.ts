import type { NextRequest } from "next/server";
import { json } from "@/lib/api";
import { cancelByCustomer } from "@/lib/booking";
import { getDb } from "@/lib/db";
import { clientIp, rateLimit, sameOrigin } from "@/lib/rateLimit";
import { berlinNow } from "@/lib/time";

/** Stornierung durch Kund:innen über den geheimen Link */
export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  if (!sameOrigin(req.headers)) return json({ error: "forbidden" }, 403);
  if (!rateLimit(`cancel:${clientIp(req.headers)}`, 20, 10 * 60_000)) return json({ error: "tooMany" }, 429);
  const { token } = await ctx.params;
  const result = cancelByCustomer(getDb(), token, berlinNow());
  const status = result === "ok" ? 200 : result === "notFound" ? 404 : 409;
  return json({ result }, status);
}
