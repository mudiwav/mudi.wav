/** Einfache Begrenzung pro IP im Arbeitsspeicher (für einen einzelnen Server ausreichend) */
import "server-only";

const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return true;
}

/**
 * Adresse des Besuchers für die Sperren. Next.js setzt X-Forwarded-For selbst, wenn der
 * Header fehlt; ein vorgeschalteter Server (z. B. nginx) hängt die echte Adresse hinten an.
 * Deshalb zählt der letzte Eintrag – vordere Einträge kann jeder selbst mitschicken.
 */
export function clientIp(headers: Headers): string {
  const parts = (headers.get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return parts.at(-1) || headers.get("x-real-ip")?.trim() || "local";
}

/** Schreibende Anfragen nur von der eigenen Seite (Schutz gegen CSRF) */
export function sameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") || headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
