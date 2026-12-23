/**
 * Looks-Galerie: Trend-Schnitte als Inspiration. Texte sind eigene Formulierungen,
 * Stilnamen sind allgemeine Begriffe. Dauer und Preis kommen aus der Preisliste.
 */
import { getService, getStylist, type L10n } from "./content";

export type LookLength = "kurz" | "mittel" | "lang";

/** Parameter der Strähnen-Grafik */
export interface LookArt {
  /** Länge 0 (Buzz) … 1 (sehr lang) */
  len: number;
  ends: "blunt" | "soft" | "choppy";
  /** Wellen 0 … 1 */
  wave?: number;
  /** Pony vorne */
  fringe?: "none" | "short" | "curtain";
  /** Seiten verblendet (Fade) */
  fade?: boolean;
  /** Bart */
  beard?: boolean;
  tone?: "brass" | "honey" | "copper";
  seed: number;
}

export interface Look {
  id: string;
  name: string;
  length: LookLength;
  service: string;
  stylist: string;
  /** Pflegeaufwand im Alltag: 1 wenig … 3 viel */
  care: 1 | 2 | 3;
  desc: L10n;
  art: LookArt;
}

export const LOOK_LENGTHS: Array<{ id: LookLength; name: L10n }> = [
  { id: "kurz", name: { de: "Kurz", en: "Short" } },
  { id: "mittel", name: { de: "Mittel", en: "Medium" } },
  { id: "lang", name: { de: "Lang", en: "Long" } },
];

export const LOOKS: Look[] = [
  {
    id: "textured-crop", name: "Textured Crop", length: "kurz", service: "fade", stylist: "deniz", care: 1,
    desc: { de: "Seiten kurz verblendet, oben fransig und matt. Morgens etwas Paste rein – fertig.", en: "Sides faded short, top choppy and matte. A dab of paste in the morning – done." },
    art: { len: 0.16, ends: "choppy", fade: true, fringe: "short", seed: 3 },
  },
  {
    id: "buzz", name: "Buzz Cut", length: "kurz", service: "maschine", stylist: "deniz", care: 1,
    desc: { de: "Eine Länge rundum, saubere Kontur im Nacken. Aufwand im Alltag: praktisch keiner.", en: "One length all over, a clean line at the neck. Daily effort: practically none." },
    art: { len: 0.05, ends: "blunt", seed: 8 },
  },
  {
    id: "fade-bart", name: "Fade & Bart", length: "kurz", service: "schnitt-bart", stylist: "deniz", care: 2,
    desc: { de: "Weicher Übergang, dazu der Bart in Form gebracht und abgestimmt. Alles in einem Termin.", en: "A soft fade with the beard shaped to match. All in one appointment." },
    art: { len: 0.2, ends: "soft", fade: true, beard: true, seed: 12 },
  },
  {
    id: "pixie", name: "Pixie", length: "kurz", service: "wsf-kurz", stylist: "mara", care: 2,
    desc: { de: "Sehr kurz, weich ins Gesicht geschnitten, im Nacken fein gestuft. Wirkt mit wenig Produkt.", en: "Very short, soft around the face, finely layered at the nape. Works with very little product." },
    art: { len: 0.28, ends: "soft", fringe: "short", seed: 21 },
  },
  {
    id: "glossy-bob", name: "Glossy Bob", length: "mittel", service: "wsf-kurz", stylist: "mara", care: 2,
    desc: { de: "Kinnlang, eine klare Kante, viel Glanz. Bleibt in Form mit einem Nachschnitt alle sechs Wochen.", en: "Chin length, one crisp line, lots of shine. Stays sharp with a trim every six weeks." },
    art: { len: 0.5, ends: "blunt", seed: 5 },
  },
  {
    id: "wolf-cut", name: "Wolf Cut", length: "mittel", service: "wsf-lang", stylist: "mara", care: 2,
    desc: { de: "Viele Stufen, Volumen am Oberkopf, lässige Spitzen. Lufttrocknen ausdrücklich erlaubt.", en: "Lots of layers, volume on top, undone ends. Air-drying explicitly allowed." },
    art: { len: 0.6, ends: "choppy", wave: 0.25, fringe: "short", seed: 17 },
  },
  {
    id: "modern-mullet", name: "Modern Mullet", length: "mittel", service: "herrenschnitt", stylist: "mara", care: 2,
    desc: { de: "Vorne und seitlich kürzer, hinten Länge – weich verbunden statt hart abgesetzt.", en: "Shorter at the front and sides, length at the back – softly blended, no hard step." },
    art: { len: 0.55, ends: "choppy", fade: true, seed: 29 },
  },
  {
    id: "curly-shag", name: "Curly Shag", length: "mittel", service: "wsf-lang", stylist: "mara", care: 3,
    desc: { de: "Für Locken und Wellen: Stufen, die jede Locke an ihren Platz fallen lassen.", en: "For curls and waves: layers that let every curl fall into place." },
    art: { len: 0.62, ends: "soft", wave: 1, seed: 33 },
  },
  {
    id: "curtain-layers", name: "Curtain Layers", length: "lang", service: "wsf-lang", stylist: "mara", care: 2,
    desc: { de: "Lange Stufen und ein mittig gescheitelter Pony, der das Gesicht einrahmt.", en: "Long layers and a centre-parted fringe that frames the face." },
    art: { len: 0.95, ends: "soft", wave: 0.15, fringe: "curtain", seed: 41 },
  },
  {
    id: "honey-balayage", name: "Honey Balayage", length: "lang", service: "balayage", stylist: "lena", care: 2,
    desc: { de: "Freihand gemalte, warme Lichter, die weich herauswachsen. Der Ansatz fällt kaum auf.", en: "Hand-painted warm highlights that grow out softly. Roots barely show." },
    art: { len: 1, ends: "soft", wave: 0.35, tone: "honey", seed: 47 },
  },
  {
    id: "copper-gloss", name: "Copper Gloss", length: "lang", service: "glossing", stylist: "lena", care: 2,
    desc: { de: "Glossing in Kupfer: mehr Glanz, wärmerer Ton, kein harter Farbwechsel. Hält etwa sechs Wochen.", en: "A copper gloss: more shine, a warmer tone, no harsh colour change. Lasts about six weeks." },
    art: { len: 0.85, ends: "blunt", wave: 0.1, tone: "copper", seed: 53 },
  },
  {
    id: "sleek-blowout", name: "Sleek Blowout", length: "lang", service: "styling", stylist: "lena", care: 1,
    desc: { de: "Glatt geföhnt mit Rundbürste, Spitzen leicht nach innen. Für den Abend, an dem es sitzen muss.", en: "Blown out smooth with a round brush, ends turned in. For the night it has to look right." },
    art: { len: 0.9, ends: "blunt", seed: 59 },
  },
];

export const getLook = (id: string) => LOOKS.find((l) => l.id === id);

/** Anmerkung, die bei „Diesen Look buchen“ vorausgefüllt wird */
export const lookNote = (look: Look, lang: "de" | "en") => (lang === "de" ? `Wunsch-Look: ${look.name}` : `Look: ${look.name}`);

/** Prüft beim Start, dass alle Looks auf echte Leistungen und passende Personen zeigen */
export function lookProblems(): string[] {
  return LOOKS.flatMap((l) => {
    const svc = getService(l.service);
    const st = getStylist(l.stylist);
    if (!svc) return [`${l.id}: Leistung ${l.service} fehlt`];
    if (!st) return [`${l.id}: Person ${l.stylist} fehlt`];
    if (!st.skills.includes(svc.cat)) return [`${l.id}: ${st.name} bietet ${svc.id} nicht an`];
    return [];
  });
}
