/**
 * Vorschau-Router: dieselben Pfade wie die echte Seite (/, /en/impressum, /termin/…),
 * in der Adresszeile als einfacher #name, z. B. #en-impressum oder #buchung-<token>.
 */
type Listener = () => void;
export type Route = { path: string; search: string; anchor: string };

let route: Route = { path: "/", search: "", anchor: "" };
const listeners = new Set<Listener>();
let renderer: ((r: Route) => Promise<void>) | null = null;
let shown = false; // ist schon eine Seite gezeichnet?

export const subscribe = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const getPath = () => route.path;
export const getRoute = () => route;

export function setPath(path: string) {
  if (route.path === path) return;
  route = { ...route, path };
  listeners.forEach((fn) => fn());
}

export function setRenderer(fn: (r: Route) => Promise<void>) { renderer = fn; }

export const isHome = (path: string) => path === "/" || path === "/en";
export const langOf = (path: string) => (path === "/en" || path.startsWith("/en/") ? "en" : "de");

/** Pfad → #name */
export function hashFor(path: string): string {
  const en = langOf(path) === "en";
  const rest = (en ? path.slice(3) : path) || "/";
  const name = rest === "/" ? "" : rest.slice(1).replace(/^termin\//, "buchung-").replace(/\//g, "-");
  if (en) return name ? `en-${name}` : "en";
  return name || "start";
}

/** #name → Pfad (oder null, wenn der Name keine Seite ist, sondern z. B. ein Abschnitt) */
export function pathFor(hash: string): string | null {
  const m = /^(en)?-?(start|impressum|datenschutz|termin|buchung-[a-z0-9]{1,64})?$/.exec(hash);
  if (!m || (!m[1] && !m[2]) || (m[1] && m[2] === "start")) return null;
  const page = !m[2] || m[2] === "start" ? "" : "/" + m[2].replace(/^buchung-/, "termin/");
  return m[1] ? `/en${page}` : page || "/";
}

export async function navigate(href: string) {
  const u = new URL(href, "https://faden.preview" + route.path);
  const next: Route = { path: u.pathname.replace(/\/+$/, "") || "/", search: u.search, anchor: decodeURIComponent(u.hash.slice(1)) };
  if (shown && next.path === route.path && next.search === route.search && next.anchor) {
    // gleicher Seite, nur Abschnitt: wie ein normaler Anker
    scrollToAnchor(next.anchor, "smooth");
    return;
  }
  await renderer?.(next);
}

export function refresh() {
  void renderer?.({ ...route, anchor: "" });
}

/** Wird nach dem Zeichnen der neuen Seite aufgerufen */
export function committed(next: Route) {
  route = next;
  shown = true;
  // neue Seite: sofort oben bzw. am Abschnitt (nicht durch die alte Seite gleiten)
  if (next.anchor) scrollToAnchor(next.anchor, "instant");
  else {
    window.scrollTo({ top: 0, behavior: "instant" });
    writeHash(hashFor(next.path));
  }
}

export let lastWritten = "";
export function writeHash(name: string) {
  lastWritten = name;
  // ein normaler #name: der Zurück-Knopf des Browsers funktioniert damit auch
  if (location.hash.slice(1) !== name) location.hash = name;
}

function scrollToAnchor(id: string, behavior: ScrollBehavior) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior });
  writeHash(id);
}
