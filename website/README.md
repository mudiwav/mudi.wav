# FADEN – Website für einen (fiktiven) Friseursalon in Krefeld

Konzeptprojekt: moderne, edle Website für einen kleinen Unisex-Salon. Vorbild war eine
veraltete Salon-Website in Krefeld. Übernommen wurden aber **keine Texte, Bilder, Namen,
Logos oder Preise**. „FADEN“ ist eine ausgedachte Marke, alle Namen, Preise und
Kontaktdaten sind erfunden. Die Seite ist nicht für die Veröffentlichung gedacht (`noindex`).

## Phase 1: Testdesigns (`designs/`)

Vier klickbare Startseiten-Entwürfe mit identischen Inhalten und Funktionen:

| Entwurf | Stil | Schriften |
|---|---|---|
| `entwurf-1-messing` | dunkel, Messing, Torbögen | Imbue + Hanken Grotesk |
| `entwurf-2-kontrast` | Schwarz/Papier, Mode-Magazin | Anybody + Libre Caslon (kursiv) |
| `entwurf-3-nachtsalon` | Nachtblau + Champagner, Boutique-Hotel | Italiana + Tenor Sans |
| `entwurf-4-atelier` | hell: Elfenbein, Tinte, Messing | Gilda Display + Familjen Grotesk |

Gemeinsam (`designs/shared/`):

- `content.js`: alle Inhalte auf Deutsch und Englisch (Leistungen, Preise, Team, Öffnungszeiten, Sondertage, Betriebsferien)
- `core.js`: Sprachumschaltung DE/EN, Live-Öffnungsstatus (immer Krefelder Zeit), NRW-Feiertage (Osterformel), Leistungen mit animiertem Kategorie-Wechsel, Team, Scroll-Effekte, Buchungsstrecke (Leistung → Friseur:in → Tag → Uhrzeit → Übersicht mit 10 % Online-Rabatt)
- `threads.js`: erzeugte Linien-Grafik („Fäden“) statt Fotos
- `fonts/`: selbst gehostete Schriften (SIL Open Font License), kein Google-Fonts-CDN

Die verbindliche Buchung (Speichern, Bestätigungs-E-Mail, Admin-Bereich) ist in den
Entwürfen bewusst noch deaktiviert und als solche beschriftet. Sie kommt in Phase 2.

### Lokal ansehen

```bash
cd website/designs && python3 -m http.server 8765
```

Dann `http://127.0.0.1:8765/` öffnen. Screenshots liegen in `designs/vorschau/`.

## Phase 2 (nach Auswahl eines Entwurfs)

Next.js + TypeScript, Tailwind CSS, Drizzle + SQLite, echtes Buchungssystem mit
Verfügbarkeitsprüfung, Admin-Bereich für Termine und freie Tage, Tests mit Vitest und Playwright.
