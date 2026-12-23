/**
 * Vorschau: Anfragen an /api/… beantwortet der echte Routen-Code direkt im Browser
 * (Verfügbarkeit, Prüfung der Eingaben, Doppelbuchungsschutz, 24-h-Stornoregel).
 */
import * as bookings from "../src/app/api/bookings/route";
import * as cancel from "../src/app/api/bookings/[token]/cancel/route";
import * as review from "../src/app/api/bookings/[token]/review/route";
import * as days from "../src/app/api/availability/days/route";
import * as next from "../src/app/api/availability/next/route";
import * as slots from "../src/app/api/availability/slots/route";

const ORIGIN = "https://faden.preview";
type Handler = (req: never, ctx: never) => Response | Promise<Response>;

function match(method: string, path: string): { fn: Handler; params?: Record<string, string> } | null {
  if (method === "GET" && path === "/api/availability/days") return { fn: days.GET as Handler };
  if (method === "GET" && path === "/api/availability/slots") return { fn: slots.GET as Handler };
  if (method === "GET" && path === "/api/availability/next") return { fn: next.GET as Handler };
  if (method === "POST" && path === "/api/bookings") return { fn: bookings.POST as Handler };
  const m = /^\/api\/bookings\/([^/]+)\/cancel$/.exec(path);
  if (method === "POST" && m) return { fn: cancel.POST as Handler, params: { token: decodeURIComponent(m[1]!) } };
  const rv = /^\/api\/bookings\/([^/]+)\/review$/.exec(path);
  if (method === "POST" && rv) return { fn: review.POST as Handler, params: { token: decodeURIComponent(rv[1]!) } };
  return null;
}

const realFetch = window.fetch.bind(window);

window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!raw.startsWith("/api/")) return realFetch(input, init);
  const url = new URL(raw, ORIGIN);
  const method = (init?.method ?? "GET").toUpperCase();
  const route = match(method, url.pathname);
  if (!route) return new Response(JSON.stringify({ error: "notFound" }), { status: 404 });
  const body = typeof init?.body === "string" ? init.body : "";
  // eigene Headers ohne Browser-Sperrliste, damit die Herkunftsprüfung wie auf dem Server läuft
  const headers = new Headers({ origin: ORIGIN, host: "faden.preview", "x-forwarded-for": "preview" });
  const req = { method, headers, nextUrl: url, url: url.href, text: async () => body };
  const res = await route.fn(req as never, { params: Promise.resolve(route.params ?? {}) } as never);
  if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return res;
};
