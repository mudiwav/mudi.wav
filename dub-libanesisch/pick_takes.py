#!/usr/bin/env python3
"""Waehlt pro Satz den besten Take: Rueck-Erkennung (Whisper, Arabisch) und Vergleich mit dem Skripttext.

    python pick_takes.py script.json stimmenordner auswahl.json
"""
import difflib, json, re, subprocess, sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

script, vdir, out = json.load(open(sys.argv[1])), Path(sys.argv[2]), sys.argv[3]
model = WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=4)


def norm(t):
    t = re.sub(r"[\u064B-\u0652\u0640]", "", t)               # Tashkeel, Tatweel
    t = re.sub(r"[^\u0621-\u064A ]", " ", t)
    t = t.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")
    return " ".join(t.split())


def load(f):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def intensity(a):
    """Wie wuetend klingt der Take: Lautheit der lauten Stellen + Anteil hoher Frequenzen (Schreien)."""
    fr = a[: len(a) // 400 * 400].reshape(-1, 400)
    rms = np.sqrt((fr ** 2).mean(1) + 1e-9)
    loud = 20 * np.log10(np.percentile(rms, 90))
    spec = np.abs(np.fft.rfft(fr * np.hanning(400), axis=1))
    hi = (spec[:, 50:].sum(1) / (spec.sum(1) + 1e-9))[rms > np.percentile(rms, 50)].mean()
    return loud + 40 * hi


choice = {}
for ln in script["lines"]:
    cands = []
    for f in sorted(vdir.glob(f"line{ln['id']:02d}_take*.wav")):
        a = load(f)
        segs, _ = model.transcribe(a, language="ar", beam_size=5)
        hyp = " ".join(s.text for s in segs)
        score = difflib.SequenceMatcher(None, norm(hyp), norm(ln["ar"])).ratio()
        dur = len(a) / 16000
        inten = intensity(a)
        print(f"Zeile {ln['id']} {f.name}: {score:.2f} int {inten:.1f} {dur:.1f}s | {hyp.strip()}", flush=True)
        cands.append((score, inten, f.name, dur))
    top = max(c[0] for c in cands)
    ok = [c for c in cands if c[0] >= top - 0.05 and c[0] >= 0.8] or [max(cands)]
    best = max(ok, key=lambda c: c[1])                 # verstaendlich genug -> der wuetendste
    choice[ln["id"]] = {"file": best[2], "score": round(best[0], 2), "intensity": round(best[1], 1)}
json.dump(choice, open(out, "w"), indent=1)
