import type { NextRequest } from "next/server";
import { bookingCode, json } from "@/lib/api";
import { createBooking } from "@/lib/booking";
import { getDb } from "@/lib/db";
import { mailConfig } from "@/lib/mailer";
import { clientIp, rateLimit, sameOrigin } from "@/lib/rateLimit";
import { berlinNow } from "@/lib/time";
import { parseBookingInput } from "@/lib/validation";

/** Neue Buchung anlegen */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers)) return json({ error: "forbidden" }, 403);
  const ip = clientIp(req.headers);
  // je Besucher und zusätzlich insgesamt – falls jemand Adressen fälscht, bleibt der Kalender geschützt
  if (!rateLimit(`book:${ip}`, 6, 10 * 60_000) || !rateLimit("book:*", 60, 10 * 60_000)) return json({ error: "tooMany" }, 429);

  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 8000) return json({ error: "invalid" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "invalid" }, 400);
  }

  const parsed = parseBookingInput(body);
  if (!parsed.ok) {
    // Bots bekommen eine scheinbar erfolgreiche Antwort, es wird aber nichts gespeichert
    if (parsed.spam) return json({ ok: true, code: "0000-0000", token: null, email: "", mailed: false }, 201);
    return json({ error: "validation", fields: parsed.errors }, 400);
  }

  const result = createBooking(getDb(), parsed.value, berlinNow());
  if (!result.ok) return json({ error: result.code }, result.code === "taken" ? 409 : 400);
  const b = result.booking;
  // „mailed“: nur behaupten, dass eine Bestätigung verschickt wird, wenn das auch stimmt
  return json({ ok: true, token: b.token, code: bookingCode(b.token), email: b.email, mailed: !!mailConfig() }, 201);
}
