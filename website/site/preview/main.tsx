/**
 * FADEN – Vorschau ohne Server. Rendert dieselben Seiten und Komponenten wie die
 * Next.js-Seite; nur Speicher (Browser statt SQLite) und Adressen (#name) unterscheiden sich.
 */
import "./api";
import { cloneElement, isValidElement, startTransition, useLayoutEffect, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import imbueUrl from "../src/fonts/imbue-latin-standard-normal.woff2";
import hankenUrl from "../src/fonts/hanken-grotesk-latin-wght-normal.woff2";
import { dict } from "@/lib/i18n";
import Layout, { generateMetadata as layoutMeta } from "../src/app/[lang]/layout";
import * as Home from "../src/app/[lang]/page";
import * as Imprint from "../src/app/[lang]/impressum/page";
import * as Privacy from "../src/app/[lang]/datenschutz/page";
import * as Booking from "../src/app/[lang]/termin/page";
import * as Manage from "../src/app/[lang]/termin/[token]/page";
import NotFound from "../src/app/[lang]/not-found";
import BookingNotFound from "../src/app/[lang]/termin/[token]/not-found";
import { NotFoundError } from "./shims/next-navigation";
import { committed, langOf, lastWritten, navigate, pathFor, setPath, setRenderer, type Route } from "./router";

/* ---------- Schriften (selbst eingebettet, keine fremden Server) ---------- */
const fonts = document.createElement("style");
fonts.textContent = `
@font-face{font-family:"Imbue";src:url(${imbueUrl}) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:"Hanken Grotesk";src:url(${hankenUrl}) format("woff2");font-weight:100 900;font-display:swap}
.font-imbue{--font-imbue:"Imbue",Didot,Georgia,serif}
.font-hanken{--font-hanken:"Hanken Grotesk",system-ui,sans-serif}`;
document.head.append(fonts);

/* ---------- ehrliche Hinweise für die Vorschau ---------- */
const de = dict("de") as Record<string, string>;
const en = dict("en") as Record<string, string>;
de["bk.doneTextNoMail"] = "Deine Buchung ist gespeichert – in dieser Vorschau nur in deinem Browser, nicht beim Salon. Über „Termin ansehen“ kannst du sie aufrufen oder stornieren.";
en["bk.doneTextNoMail"] = "Your booking is saved – in this preview only in your browser, not at the salon. Use “View booking” to open or cancel it.";
de["footer.demo"] += " Vorschau-Version: Buchungen werden nur in diesem Browser gespeichert.";
en["footer.demo"] += " Preview version: bookings are only stored in this browser.";

/* ---------- Server-Komponenten im Browser auflösen ---------- */
type AnyProps = Record<string, unknown> & { children?: ReactNode };
const isAsync = (fn: unknown) => typeof fn === "function" && fn.constructor.name === "AsyncFunction";

async function resolve(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolve));
  if (!isValidElement(node)) return node;
  const el = node as ReactElement<AnyProps>;
  if (isAsync(el.type)) return resolve(await (el.type as (p: AnyProps) => Promise<ReactNode>)(el.props));
  if (el.type === "html" || el.type === "body") {
    // <html>/<body> gibt es schon: Sprache und Schriften dort setzen, Inhalt einhängen
    const target = el.type === "html" ? document.documentElement : document.body;
    if (typeof el.props.lang === "string") target.lang = el.props.lang;
    if (typeof el.props.className === "string") target.classList.add(...el.props.className.split(" ").filter(Boolean));
    return resolve(el.props.children);
  }
  const props: AnyProps = {};
  for (const [k, v] of Object.entries(el.props)) if (k !== "children" && isValidElement(v)) props[k] = await resolve(v);
  const kids = el.props.children;
  if (kids === undefined) return Object.keys(props).length ? cloneElement(el, props) : el;
  return Array.isArray(kids) ? cloneElement(el, props, ...((await resolve(kids)) as ReactNode[])) : cloneElement(el, { ...props, children: await resolve(kids) });
}

/* ---------- Seiten ---------- */
type PageMod = { default: (p: never) => Promise<ReactNode>; generateMetadata?: (p: never) => Promise<{ title?: unknown }> };

function pick(path: string): { mod: PageMod; params: Record<string, string> } | null {
  const lang = langOf(path);
  const rest = (lang === "en" ? path.slice(3) : path) || "/";
  if (rest === "/") return { mod: Home as unknown as PageMod, params: { lang } };
  if (rest === "/impressum") return { mod: Imprint as unknown as PageMod, params: { lang } };
  if (rest === "/datenschutz") return { mod: Privacy as unknown as PageMod, params: { lang } };
  if (rest === "/termin") return { mod: Booking as unknown as PageMod, params: { lang } };
  const m = /^\/termin\/([^/]+)$/.exec(rest);
  if (m) return { mod: Manage as unknown as PageMod, params: { lang, token: m[1]! } };
  return null;
}

async function titleFor(mod: PageMod | null, args: object, lang: string) {
  const base = (await layoutMeta({ params: Promise.resolve({ lang }) })).title as { default: string };
  const own = mod?.generateMetadata ? (await mod.generateMetadata(args as never)).title : undefined;
  if (typeof own === "string") return `${own} · FADEN`;
  if (own && typeof own === "object" && "absolute" in own) return String((own as { absolute: string }).absolute);
  return base.default;
}

function Committed({ onDone }: { onDone: () => void }) {
  useLayoutEffect(onDone, [onDone]);
  return null;
}

const root = createRoot(document.getElementById("app")!);
let seq = 0;

async function render(next: Route) {
  const id = ++seq;
  const lang = langOf(next.path);
  const found = pick(next.path);
  const params = Promise.resolve(found?.params ?? { lang });
  const searchParams = Promise.resolve(Object.fromEntries(new URLSearchParams(next.search)));
  const args = { params, searchParams };
  let page: ReactNode;
  try {
    page = found ? await resolve(await found.mod.default(args as never)) : <NotFound />;
  } catch (e) {
    if (!(e instanceof NotFoundError)) throw e;
    page = found?.params.token ? <BookingNotFound /> : <NotFound />;
  }
  if (id !== seq) return; // inzwischen wurde weiter navigiert
  const title = await titleFor(found?.mod ?? null, args, lang);
  const tree = await resolve(<Layout params={Promise.resolve({ lang })}>{page}</Layout>);
  if (id !== seq) return;
  setPath(next.path);
  document.title = title;
  const done = () => committed(next);
  startTransition(() => root.render(<>{tree}<Committed key={id} onDone={done} /></>));
}

setRenderer(render);

/* ---------- Links und Adresse ---------- */
// Einfache Links auf Seiten der Website (z. B. „/#leistungen“ von Unterseiten) ohne Neuladen öffnen
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const a = (e.target as Element | null)?.closest?.("a");
  const href = a?.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("//")) return;
  e.preventDefault();
  void navigate(href);
});

function fromHash() {
  const name = decodeURIComponent(location.hash.slice(1));
  if (name && name === lastWritten) return; // eben selbst gesetzt
  const path = pathFor(name);
  if (path) return void navigate(path);
  // Abschnitt (#leistungen …): steht er schon auf der Seite, scrollt der Browser selbst
  if (name && document.getElementById(name)) return;
  const home = document.documentElement.lang === "en" ? "/en" : "/";
  void navigate(name ? `${home}#${name}` : home);
}

window.addEventListener("hashchange", fromHash);
fromHash();
