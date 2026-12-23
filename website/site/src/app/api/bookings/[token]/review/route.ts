import type { NextRequest } from "next/server";
import { json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { clientIp, rateLimit, sameOrigin } from "@/lib/rateLimit";
import { parseReviewInput, submitReview } from "@/lib/reviews";
import { berlinNow } from "@/lib/time";

/** Bewertung zu einem vergangenen Termin abgeben (über den geheimen Termin-Link) */
export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  if (!sameOrigin(req.headers)) return json({ error: "forbidden" }, 403);
  if (!rateLimit(`review:${clientIp(req.headers)}`, 10, 10 * 60_000)) return json({ error: "tooMany" }, 429);
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 4000) return json({ error: "invalid" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const parsed = parseReviewInput(body);
  if (!parsed.ok) {
    if (parsed.spam) return json({ ok: true }, 201); // Bots: scheinbar erfolgreich, nichts gespeichert
    return json({ error: "validation", fields: parsed.errors }, 400);
  }
  const { token } = await ctx.params;
  const result = submitReview(getDb(), token, parsed.value, berlinNow());
  if (!result.ok) return json({ error: result.code }, result.code === "notFound" ? 404 : 409);
  return json({ ok: true }, 201);
}
