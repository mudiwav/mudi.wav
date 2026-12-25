#!/usr/bin/env python3
"""Erzeugt die libanesischen Stimmen mit Chatterbox Multilingual (MIT).
Jede Figur behaelt die Klangfarbe aus dem Original (Referenz-Ausschnitt), Emotion ueber `exaggeration`.
Pro Satz mehrere Takes; die Auswahl macht pick_takes.py per Rueck-Erkennung.

    python gen_voices.py script.json original_24k.wav ausgabeordner [takes]
"""
import json, subprocess, sys
from pathlib import Path

import torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS

script, orig, out = json.load(open(sys.argv[1])), sys.argv[2], Path(sys.argv[3])
takes = int(sys.argv[4]) if len(sys.argv) > 4 else 2
out.mkdir(parents=True, exist_ok=True)

refs = {}
for who, sp in script["speakers"].items():
    r = out / f"ref_{who}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(sp["ref"][0]), "-to", str(sp["ref"][1]), "-i", orig,
                    "-ac", "1", str(r)], check=True)
    refs[who] = str(r)

model = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
for ln in script["lines"]:
    sp = script["speakers"][ln["who"]]
    for k in range(takes):
        f = out / f"line{ln['id']:02d}_take{k}.wav"
        if f.exists():
            continue
        # Variation je Take: Emotion etwas hoeher/niedriger, cfg niedrig = ruhigeres Tempo, weniger deutscher Akzent
        ex = sp["exaggeration"] + [0.0, 0.15, -0.1, 0.25, 0.05][k % 5]
        cfg = [sp["cfg"], 0.0, sp["cfg"], 0.1, 0.3][k % 5]
        wav = model.generate(ln["ar"], language_id="ar", audio_prompt_path=refs[ln["who"]],
                             exaggeration=max(0.3, ex), cfg_weight=cfg, temperature=0.85)
        ta.save(str(f), wav, model.sr)
        print(f"Zeile {ln['id']} Take {k}: {wav.shape[-1] / model.sr:.1f}s", flush=True)
