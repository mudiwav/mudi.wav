/**
 * Inhalte des fiktiven Salons FADEN (Krefeld).
 * Einzige Quelle für Leistungen, Preise, Team, Öffnungszeiten und Buchungsregeln.
 * Alle Namen, Preise und Kontaktdaten sind ausgedacht.
 */

export type Lang = "de" | "en";
export const LANGS: Lang[] = ["de", "en"];

/** Text in beiden Sprachen */
export type L10n = Record<Lang, string>;

export type CategoryId = "damen" | "herren" | "bart" | "farbe" | "extras";

export interface Category {
  id: CategoryId;
  name: L10n;
}

export interface Service {
  id: string;
  cat: CategoryId;
  /** Preis in Euro */
  price: number;
  /** „ab“-Preis: Endpreis hängt von Länge/Aufwand ab */
  from?: boolean;
  /** Dauer in Minuten */
  duration: number;
  name: L10n;
  desc: L10n;
}

export interface Stylist {
  id: string;
  name: string;
  initials: string;
  skills: CategoryId[];
  /** Arbeitstage: 0 = Sonntag … 6 = Samstag */
  workdays: number[];
  role: L10n;
  bio: L10n;
}

export const BRAND = "FADEN";

export const CONTACT = {
  street: "Samtgasse 7",
  zip: "47798",
  city: "Krefeld",
  phone: "02151 00 00 00",
  phoneHref: "tel:+492151000000",
  email: "hallo@faden-krefeld.example",
  mapsHref: "https://www.google.com/maps/search/?api=1&query=Krefeld%20Innenstadt",
} as const;

/** Regeln der Online-Buchung */
export const BOOKING_RULES = {
  /** Online-Rabatt (0.1 = 10 %) */
  onlineDiscount: 0.1,
  /** Raster der Startzeiten in Minuten */
  slotStep: 15,
  /** Mindestvorlauf in Minuten */
  leadMinutes: 120,
  /** So viele Tage im Voraus buchbar */
  maxDaysAhead: 56,
  /** Kostenlos stornierbar bis so viele Stunden vorher */
  cancelHours: 24,
} as const;

/** Reguläre Öffnungszeiten. 0 = Sonntag … 6 = Samstag, null = Ruhetag */
export const WEEKLY_HOURS: Record<number, [string, string] | null> = {
  0: null,
  1: null,
  2: ["09:00", "19:00"],
  3: ["09:00", "19:00"],
  4: ["10:00", "20:00"],
  5: ["09:00", "19:00"],
  6: ["09:00", "16:00"],
};

/** Startwerte für Schließtage/Sonderzeiten. Danach pflegt der Inhaber sie im Admin-Bereich. */
export const SEED_CLOSURES: Array<{
  from: string;
  to: string;
  open: string | null;
  close: string | null;
  label: L10n;
}> = [
  { from: "2026-12-24", to: "2026-12-24", open: "09:00", close: "13:00", label: { de: "Heiligabend", en: "Christmas Eve" } },
  { from: "2026-12-28", to: "2027-01-02", open: null, close: null, label: { de: "Betriebsferien", en: "Salon holidays" } },
  { from: "2027-02-08", to: "2027-02-08", open: "09:00", close: "14:00", label: { de: "Rosenmontag", en: "Carnival Monday" } },
];

export const CATEGORIES: Category[] = [
  { id: "damen", name: { de: "Damen", en: "Women" } },
  { id: "herren", name: { de: "Herren", en: "Men" } },
  { id: "bart", name: { de: "Bart & Rasur", en: "Beard & Shave" } },
  { id: "farbe", name: { de: "Farbe", en: "Colour" } },
  { id: "extras", name: { de: "Extras", en: "Extras" } },
];

const s = (
  id: string, cat: CategoryId, price: number, duration: number,
  de: [string, string], en: [string, string], from = false,
): Service => ({ id, cat, price, duration, from, name: { de: de[0], en: en[0] }, desc: { de: de[1], en: en[1] } });

export const SERVICES: Service[] = [
  s("wsf-kurz", "damen", 49, 45, ["Waschen, Schneiden, Föhnen – kurz", "Beratung, Schnitt und ein Finish, das hält."], ["Wash, cut & blow-dry – short", "Consultation, cut and a finish that lasts."]),
  s("wsf-lang", "damen", 62, 60, ["Waschen, Schneiden, Föhnen – lang", "Für Längen ab Schulter, inklusive Pflege."], ["Wash, cut & blow-dry – long", "For shoulder length and longer, care included."]),
  s("styling", "damen", 32, 30, ["Föhnen & Styling", "Glatt, Wellen oder Volumen – fürs Wochenende."], ["Blow-dry & styling", "Sleek, waves or volume – weekend ready."]),
  s("hochstecken", "damen", 49, 45, ["Hochsteckfrisur", "Für Hochzeiten, Abschlussbälle und große Abende."], ["Updo", "For weddings, proms and big nights."], true),

  s("herrenschnitt", "herren", 28, 30, ["Haarschnitt", "Waschen, Schnitt, Styling."], ["Haircut", "Wash, cut, styling."]),
  s("fade", "herren", 32, 40, ["Fade / Skin Fade", "Saubere Übergänge, scharfe Konturen."], ["Fade / skin fade", "Clean transitions, sharp lines."]),
  s("maschine", "herren", 17, 20, ["Maschinenschnitt", "Eine Länge, schnell und exakt."], ["Clipper cut", "One length, quick and precise."]),
  s("schnitt-bart", "herren", 44, 50, ["Haarschnitt + Bart", "Das komplette Paket."], ["Haircut + beard", "The complete package."]),

  s("bart", "bart", 19, 20, ["Bart formen", "Konturen, Länge, Pflegeöl."], ["Beard shaping", "Lines, length, beard oil."]),
  s("rasur", "bart", 24, 30, ["Nassrasur mit heißem Tuch", "Klassisch mit Klinge und warmem Handtuch."], ["Hot-towel wet shave", "Classic blade shave with a warm towel."]),
  s("bart-ritual", "bart", 35, 40, ["Bart-Ritual", "Dampf, Rasur, Maske und Massage."], ["Beard ritual", "Steam, shave, mask and massage."]),

  s("ansatz", "farbe", 45, 60, ["Ansatzfarbe", "Deckend oder ton-in-ton."], ["Root colour", "Full coverage or tone-on-tone."], true),
  s("straehnen", "farbe", 69, 90, ["Strähnen mit Folie", "Gezielte Lichtreflexe."], ["Foil highlights", "Precise light reflections."], true),
  s("balayage", "farbe", 119, 150, ["Balayage", "Freihand gemalt, weicher Verlauf."], ["Balayage", "Hand-painted, soft grow-out."], true),
  s("glossing", "farbe", 35, 30, ["Glossing", "Mehr Glanz, frischer Farbton."], ["Gloss", "More shine, refreshed tone."]),

  s("kopfmassage", "extras", 10, 10, ["Kopfmassage", "Zehn Minuten nur für dich."], ["Scalp massage", "Ten minutes just for you."]),
  s("brauen", "extras", 10, 10, ["Augenbrauen zupfen", "Saubere Form, natürlich belassen."], ["Eyebrow shaping", "Clean shape, kept natural."]),
  s("kinder", "extras", 22, 25, ["Kinderhaarschnitt", "Bis 12 Jahre."], ["Kids' haircut", "Up to age 12."]),
];

export const TEAM: Stylist[] = [
  {
    id: "lena", name: "Lena Albers", initials: "LA", skills: ["damen", "farbe", "extras"], workdays: [2, 4, 5, 6],
    role: { de: "Colour & Balayage", en: "Colour & balayage" },
    bio: { de: "Malt Farbe frei Hand und erklärt dir vorher genau, was passiert.", en: "Paints colour freehand and explains every step beforehand." },
  },
  {
    id: "deniz", name: "Deniz Kaya", initials: "DK", skills: ["herren", "bart", "extras"], workdays: [2, 3, 4, 5, 6],
    role: { de: "Fades & Bart", en: "Fades & beards" },
    bio: { de: "Übergänge wie gezeichnet. Nimmt sich für jede Rasur Zeit.", en: "Transitions like a drawing. Takes his time with every shave." },
  },
  {
    id: "mara", name: "Mara Jansen", initials: "MJ", skills: ["damen", "herren", "farbe", "extras"], workdays: [2, 3, 5, 6],
    role: { de: "Schnitt & Styling", en: "Cut & styling" },
    bio: { de: "Findet den Schnitt, der auch am dritten Tag noch sitzt.", en: "Finds the cut that still works on day three." },
  },
];

/** Schnellwahl bei „Nächste freie Termine“ (der erste Eintrag ist voreingestellt) */
export const QUICK_SERVICES = ["herrenschnitt", "wsf-kurz", "fade", "bart"] as const;

export const getService = (id: string) => SERVICES.find((x) => x.id === id);
export const getStylist = (id: string) => TEAM.find((x) => x.id === id);
export const isLang = (v: unknown): v is Lang => v === "de" || v === "en";
