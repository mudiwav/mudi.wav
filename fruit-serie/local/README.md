# Lokale Gratis-Produktion (ohne Videoslash)

Läuft komplett auf der CPU, ohne Abo:
- **Bilder:** SDXL base 1.0 + SDXL-Lightning 4-Step (OpenRAIL++), ~40 s pro Bild
- **Stimme:** Piper TTS, deutsche Stimme „Thorsten“ (high), leicht tiefer gepitcht
- **Schnitt:** ffmpeg – Zoom pro Bild, Untertitel (Montserrat Black), Hook-Text, selbst erzeugter Ambient-Sound

```bash
python gen_images.py ../manifest.json 1 <bilder> <modelle> [shot:seedoffset ...]
python make_episode.py ../manifest.json 1 <bilder> <arbeit> <piper.onnx> <fonts> folge01.mp4
```

Grenzen: SDXL zeichnet Obst-Köpfe deutlich schlechter und unbeständiger als Flux 2 Pro
(Blaubeere/Orange werden oft zu Hoodie/Mensch). Für die finale Qualität: Videoslash Flux 2 Pro.
