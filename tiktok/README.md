# TikTok-Videos bauen

Baut aus einem Drehbuch (`szenen.json`) und einem Ordner mit Bildern ein fertiges Hochkant-Video (1080x1920) mit KI-Stimmen, Zoom-Bewegung, Untertiteln und Soundeffekten.

## Benutzung

```bash
pip install -r tiktok/requirements.txt
python3 tiktok/build.py tiktok/folge1_doener
```

Ergebnis: `tiktok/folge1_doener/out/video.mp4`

- **Bilder:** `bilder/szene_01.png` bis `szene_22.png` (auch `.jpg`/`.webp`). Ein echter KI-Clip geht als `szene_05.mp4`. Fehlt ein Bild, wird eine Platzhalter-Karte eingesetzt.
- **Stimmen:** Deutsche Piper-Stimmen über sherpa-onnx, laufen offline. Beim ersten Start werden sie nach `tiktok/.models/` geladen (ca. 300 MB, von GitHub).
- **Drehbuch ändern:** in `szenen.json` Text, Gefühl (`neutral`, `muede`, `wuetend`, `schreien`, `fluestern`, `ueberrascht`, `boese`, `weinend`, `trocken`), Soundeffekte und Bewegung je Szene. Spricht die Stimme ein Wort falsch, unter `aussprache` eine andere Schreibweise angeben; der Untertitel bleibt.
