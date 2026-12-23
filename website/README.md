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

## Phase 2: fertige Website (`site/`)

Gewählt wurde **Entwurf 1 „Messing“**. Daraus ist eine vollständige, funktionierende Website entstanden.

**Technik:** Next.js 16 (App Router) + React 19 + TypeScript. Eigenes CSS, keine UI- oder
Animationsbibliothek. Die Datenbank ist das in Node.js eingebaute SQLite (`node:sqlite`), es gibt
also keinen Datenbankserver und kein zusätzliches Paket. Getestet wird mit Vitest (Logik) und
Playwright (Browser).

### Was die Seite kann

- **Startseite**: Hero, Leistungen und Preise mit animiertem Kategorie-Wechsel, Team,
  Öffnungszeiten mit Live-Status in Krefelder Zeit, besondere Tage (NRW-Feiertage und
  eingetragene Schließtage), Anfahrt.
- **Nächste freie Termine**: direkt unter dem Einstieg, live aus dem Buchungskalender.
  - Je Tag die früheste Zeit und weitere Zeiten über den Tag verteilt, jeweils mit der
    Person, die den Termin bekäme.
  - Ein Tipp auf eine Zeit öffnet die Buchung bei Schritt 5, nur noch Name und Kontakt fehlen.
  - Die Liste aktualisiert sich jede Minute und sofort nach einer Buchung.
- **Looks-Galerie**: 12 Trend-Schnitte mit Längen-Filter.
  - Grafiken statt Fotos: Jede Strähnen-Zeichnung wird aus Länge, Spitzen, Wellen, Pony,
    Fade, Bart und Farbton erzeugt.
  - Dauer und Preis kommen aus der Preisliste.
  - „Diesen Look buchen“ wählt Leistung und Person vor und trägt den Wunsch-Look als
    Anmerkung ein.
- **Echte Online-Buchung**: Leistung → Friseur:in (oder „egal wer“) → Tag → Uhrzeit → Daten.
  - Freie Zeiten berechnet der Server aus Öffnungszeiten, Arbeitstagen, Feiertagen,
    Schließtagen und bestehenden Terminen.
  - Doppelbuchungen sind ausgeschlossen, weil der Server die Verfügbarkeit in einer
    Schreib-Transaktion noch einmal prüft.
  - 10 % Online-Rabatt, Buchungscode, Bestätigung per E-Mail mit Kalender-Anhang.
- **Termin verwalten**: über einen geheimen Link `/termin/<token>`. Online stornieren geht
  bis 24 Stunden vorher, danach zeigt die Seite einen Hinweis, dass man anrufen soll.
- **Admin-Bereich** `/admin`:
  - Termine (14-Tage-Ansicht, Salon kann absagen).
  - Schließtage und Sonderöffnungszeiten anlegen und löschen.
  - Postausgang: alle E-Mails mit Versandstatus, „Erneut senden“, Test-Mail und
    HTML-Vorschau.
- **Bewertungen** (echt, ohne ausgedachte Einträge):
  - Bewerten kann nur, wer einen Termin hatte: über den persönlichen Termin-Link, ab Ende des
    Termins bis 60 Tage danach, je Termin einmal. Mit Einwilligung zur Veröffentlichung.
  - Öffentlich erscheint nur Vorname und Initial („Rita T.“), dazu Leistung und Monat.
  - Sichtbar erst nach Freigabe im Admin-Bereich (Reiter „Bewertungen“). Ohne freigegebene
    Bewertung ist der Bereich auf der Startseite ausgeblendet.
  - Hinweis auf der Seite, wie geprüft wird (§ 5b UWG). Im Admin-Bereich der Hinweis, auch
    kritische Bewertungen freizugeben.
- **Häufige Fragen** (`#fragen`, auch in der Fußzeile): acht Antworten als aufklappbare Liste
  (ohne JavaScript bedienbar), mit strukturierten Daten für Suchmaschinen. Zahlen wie Rabatt,
  Stornofrist und Kinderpreis kommen direkt aus den Buchungsregeln und Preisen.
- **Auf dem Handy**:
  - Buchungsleiste unten („Termin buchen · −10 %“ und Anrufen). Sie erscheint nach dem
    Einstieg und verschwindet bei anderen Buchen-Knöpfen und bei geöffnetem Menü.
  - Tippflächen mindestens 44 px. Getestet bis 320 px Breite (iPhone SE).
- **Feinheiten**: Scroll-Fortschrittslinie in Messing, weicher Seitenübergang über View
  Transitions. Bei „Bewegung reduzieren“ ist beides aus.
- **Sprachen**: Deutsch unter `/`, Englisch unter `/en`, umschaltbar über den Knopf oben rechts.
- **Sicherheit**:
  - Content-Security-Policy und Schutz vor Einbettung in fremde Seiten.
  - Schreibende Anfragen nur von der eigenen Seite (Origin-Prüfung).
  - Rate-Limits je Besucher und eine Obergrenze für alle Buchungen zusammen.
    - Hinter einem Reverse-Proxy muss dieser `X-Forwarded-For` setzen; bei nginx ist das
      `proxy_add_x_forwarded_for`.
    - Gezählt wird der letzte Eintrag, denn nur den setzt der eigene Server.
  - Honeypot gegen Bots, Prüfung aller Eingaben auf dem Server.
  - Admin-Login mit signiertem httpOnly-Cookie.
- **SEO**: Metadaten, `hreflang`, strukturierte Daten (`HairSalon`), Sitemap.
  Standardmäßig `noindex`, freischalten mit `SITE_INDEXABLE=true`.

### Vorschau ohne Server (zum Zeigen per Link)

`preview/` baut dieselbe Seite als eine einzige HTML-Datei, die ohne Server läuft:

```bash
cd website/site
npm run preview:build      # → preview/dist/index.html
NODE_PATH=$(npm root -g) npm run preview:check   # 10 Browser-Prüfungen
```

- Es sind dieselben Seiten, Komponenten und API-Routen. Nur einige Server-Module sind ersetzt
  (`preview/shims/`): Buchungen liegen im `localStorage` des Browsers statt in SQLite, E-Mails
  entfallen, und die Seiten heißen in der Adresszeile `#start`, `#en-impressum`,
  `#buchung-<token>` usw.
- Buchen, die freien Zeiten, der Schutz gegen Doppelbuchungen und die 24-Stunden-Regel beim
  Stornieren laufen dadurch mit dem echten Code.
- Ehrlich gekennzeichnet: Bestätigung und Fußzeile sagen, dass Buchungen nur in diesem Browser
  gespeichert werden. Den Admin-Bereich gibt es in der Vorschau nicht.

### Starten

Voraussetzung: Node.js ab 22.13.

```bash
cd website/site
npm install
npm run dev          # http://localhost:3000, Admin-Passwort im Dev-Modus: faden-demo
```

Für den Produktivbetrieb `.env.example` nach `.env.local` kopieren und `ADMIN_PASSWORD`
setzen (mindestens 8 Zeichen, ohne Passwort ist der Admin-Bereich gesperrt). Dann:

```bash
npm run build && npm start
```

Die Datenbank wird beim ersten Start unter `data/faden.db` angelegt. Node gibt dabei den
Hinweis „SQLite is an experimental feature“ aus. Der ist harmlos.

### E-Mail-Versand einrichten

Die Website verschickt E-Mails über SMTP. Das geht mit jedem normalen Mail-Postfach
(z. B. IONOS, Strato, All-Inkl, Mailbox.org, Google Workspace) oder einem Versanddienst.
Die Zugangsdaten stehen beim Anbieter meist unter „SMTP“ oder „Postausgangsserver“.
In `.env.local` eintragen:

```bash
SMTP_HOST=smtp.dein-anbieter.de
SMTP_PORT=587
SMTP_USER=termine@deine-domain.de
SMTP_PASS=dein-passwort
MAIL_FROM="FADEN Krefeld <termine@deine-domain.de>"
MAIL_NOTIFY=team@deine-domain.de      # optional: Kopie jeder Buchung an den Salon
SITE_URL=https://deine-domain.de      # wichtig: daraus entstehen die Links in den Mails
```

Danach den Server neu starten. Unter `/admin` → Postausgang mit „Test senden“ prüfen.

**Mit Gmail:**

1. Im Google-Konto die Bestätigung in zwei Schritten einschalten
   (myaccount.google.com → Sicherheit).
2. Unter myaccount.google.com/apppasswords ein App-Passwort erstellen, z. B. mit dem
   Namen „FADEN“. Das ergibt 16 Buchstaben. Die angezeigten Leerzeichen sind egal.
3. `.env.local`:

   ```bash
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=deine.adresse@gmail.com
   SMTP_PASS=abcdefghijklmnop
   MAIL_FROM="FADEN Krefeld <deine.adresse@gmail.com>"
   ```

   Als Absender muss die eigene Gmail-Adresse stehen, der Name davor ist frei wählbar.
   Gmail erlaubt rund 500 Empfänger pro Tag. Das reicht für Vorführungen und kleine Salons.
   Der Admin-Bereich warnt, wenn etwas nicht zusammenpasst, und erklärt Fehlermeldungen.

So funktioniert der Versand:

- **Bestätigung** an die Kundin oder den Kunden: HTML- und Textfassung, Link zum Verwalten,
  Kalender-Anhang (`.ics`) mit Erinnerung 2 Stunden vorher.
- **Absage** (durch Kund:in oder Salon): Diese Mail entfernt den Termin auch aus dem Kalender.
- **Kopie an den Salon** bei neuen Buchungen und Online-Stornierungen, wenn `MAIL_NOTIFY`
  gesetzt ist.
- Jede Mail wird **zuerst im Postausgang gespeichert** und dann im Hintergrund verschickt.
  - Ist der Mailserver kurz nicht erreichbar, versucht der Server es nach 1, 5, 15 und
    60 Minuten erneut.
  - Danach gilt die Mail als „fehlgeschlagen“ und lässt sich im Admin erneut senden.
  - Eine Buchung scheitert also nie an einem Mailproblem.
- Ohne SMTP-Einstellungen werden Mails nur gespeichert. Das ist praktisch für Vorführungen.
- Passwörter erscheinen nie in Fehlermeldungen. Unverschlüsselter Versand ist nur zu einem
  Mailserver auf demselben Rechner erlaubt.

### Prüfen

```bash
npm run typecheck && npm run lint && npm test   # Typen, Lint, 53 Unit-Tests
npm run build && npm run test:e2e               # 27 Browser-Prüfungen (Desktop, Tablet, zwei Handys)
```

Für die E2E-Tests wird einmalig Chromium gebraucht: `npx playwright install chromium`.
Der Test startet den Server selbst, mit einer leeren Test-Datenbank und einem lokalen
SMTP-Testserver. Darüber prüft er, ob die E-Mails wirklich verschickt werden.
Screenshots landen in `e2e/out/`.

### Wo was liegt

| Pfad | Inhalt |
|---|---|
| `src/lib/content.ts` | Preise, Leistungen, Team, Öffnungszeiten, Startwerte für Schließtage |
| `src/lib/i18n.ts` | alle Texte (DE/EN) |
| `src/lib/schedule.ts`, `availability.ts`, `time.ts` | Öffnungszeiten, Feiertage, freie Zeiten |
| `src/lib/looks.ts`, `src/components/LookArt.tsx` | Looks-Galerie: Inhalte und erzeugte Grafiken |
| `src/lib/openings.ts`, `src/components/NextSlots.tsx` | Nächste freie Termine |
| `src/lib/db.ts`, `booking.ts` | Datenbank, Buchen/Stornieren |
| `src/lib/mail.ts`, `mailer.ts`, `ics.ts` | E-Mail-Inhalte, SMTP-Versand mit Wiederholung, Kalender-Anhang |
| `src/app/[lang]/` | öffentliche Seiten |
| `src/app/admin/` | Admin-Bereich |
| `src/app/api/` | Schnittstellen für Kalender, Uhrzeiten, Buchen, Stornieren |
| `e2e/run.mjs` | Browser-Tests |

Impressum und Datenschutz sind als Platzhalter gekennzeichnet. Vor einer echten
Veröffentlichung müssen dort geprüfte Angaben stehen.
