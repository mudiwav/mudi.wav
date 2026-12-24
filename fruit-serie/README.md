# OBSTVIERTEL – 30 Folgen KI-Serie für TikTok

## Kanal-Analyse (Vorbild: Fruit-Head-Crime-Serien)

| Merkmal | Was funktioniert |
|---|---|
| **Figuren** | Menschliche Körper mit riesigen, fotorealistischen Obst-Köpfen (Blaubeere, Drachenfrucht, Ananas, Orange, Zitrone, Birne …), wütende, ausdrucksstarke Gesichter |
| **Genre** | Deutsche Straßen-/Gangster-Drama: Razzia, Verhör, Knast (orange Overalls), Notaufnahme, Feuer, Autos bei Nacht |
| **Look** | Hyperrealistisch, Film-Still, dunkel, Regen, Neon, Blaulicht, Teal-Orange-Grading, 9:16 |
| **Format** | Fortlaufende Serie mit festen Figuren → Zuschauer kommen für die nächste Folge zurück; Top-Folgen (1M+) sind angepinnt |
| **Hook** | Starker erster Satz, Cliffhanger am Ende („Folge X kommt…“) |

Daraus entstand eine **eigene** Serie mit eigenen Figuren und eigener Story (keine Kopie): 30 Folgen à 1:30, ein durchgehender Staffelbogen.

## Figuren
Bruno Blau (Blaubeere, Boss) · Drago (Drachenfrucht, Hitzkopf) · Andi (Ananas, Muskeln) · Oskar (Orange, der Neue/Hauptfigur) · Kommissar Zitrone (Zitrone, korrupter Bulle) · Benno Birne (Birne, Ratte) · Don Kokos (Kokosnuss, Hafen-Boss) · Paprika (Paprika, Vollstrecker) · Apfel (grüner Apfel, Hacker).
Feste Beschreibungen in `bible.py` → jede Figur sieht in allen 660 Bildern gleich aus.

## Dateien
- `episodes_*.txt` – Quelltext: pro Szene `Sprechertext || Szenenbeschreibung`
- `bible.py` – Stil-Prompt, Figuren, Videoslash-Einstellungen, Hashtags
- `build.py` – baut Skripte + Prompts + Timing (`python3 fruit-serie/build.py`)
- `skripte/folge_01.md … folge_30.md` – fertige Skripte: Hook, Caption, Voiceover, Shotlist mit Timecodes und Prompts
- `manifest.json` – alles maschinenlesbar für die Produktion

## Produktion pro Folge (Videoslash)
1. **22 Bilder** mit `flux2-pro`, 9:16, 1 MP (≈ 0,15 Credits/Bild)
2. **Voiceover** mit `generate_speech`, Stimme „Dark, German voice“ (Alternative: „Christian Plasa – Deep Narration“)
3. **Editor**: Projekt 1080×1920, Bilder als Sequenz (3–5 s je Bild, an echte Audiolänge angepasst, leichter Zoom/Ken-Burns), Voiceover-Spur, Untertitel, Hook-Text in den ersten 3 s
4. **Export** MP4 1080×1920 → direkt TikTok

**Gesamt:** 660 Bilder ≈ 99 Credits + 30 Voiceovers + Exporte.
