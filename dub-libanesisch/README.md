# Libanesische Synchronfassung (TikTok-Video „ki Früchte“)

Pipeline, komplett lokal und kostenlos:
1. `fix_video.py` – türkische Flaggen/Abzeichen → libanesische Flagge (CSRT-Tracking, Licht bleibt), alte Untertitel entfernen
2. `gen_voices.py` – Stimmen mit Chatterbox Multilingual (MIT), Klangfarbe der Original-Figuren, Emotion hochgedreht
3. `pick_takes.py` – bester Take pro Satz per Whisper-Rückerkennung
4. `assemble.py` – Szenen leicht strecken, Stimm-Effekte, deutsche Untertitel, Export 1080×1920

Text und Übersetzung: `script.json`.
