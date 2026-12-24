#!/usr/bin/env python3
"""Baut aus den Episoden-Dateien die fertigen Skripte, Prompts und das Produktions-Manifest.

    python3 fruit-serie/build.py

Ausgabe:
  fruit-serie/skripte/folge_XX.md   – Skript pro Folge (Voiceover, Timing, Prompts)
  fruit-serie/manifest.json         – alles maschinenlesbar fuer die Videoslash-Produktion
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bible as B  # noqa: E402

WORDS_PER_SEC = 2.35  # ruhige, dramatische deutsche Erzaehlstimme


def parse(path):
    eps, cur = [], None
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("=== "):
            num, title = line[4:].split(" | ", 1)
            cur = {"episode": int(num), "title": title.strip(), "scenes": []}
            eps.append(cur)
        elif line.startswith("HOOK:"):
            cur["hook"] = line[5:].strip()
        elif line.startswith("CAPTION:"):
            cur["caption"] = line[8:].strip()
        else:
            narration, scene = (s.strip() for s in line.split("||"))
            cur["scenes"].append({"narration": narration, "scene": scene})
    return eps


def expand(scene):
    used = re.findall(r"\{(\w+)\}", scene)
    for key in set(used):
        if key not in B.CHARACTERS:
            raise KeyError(f"Unbekannte Figur {{{key}}} in: {scene}")
    text = scene
    for key in dict.fromkeys(used):           # erste Nennung = volle Beschreibung
        name, desc = B.CHARACTERS[key].split(", ", 1)
        text = text.replace("{" + key + "}", f"{name} ({desc})", 1)
        text = text.replace("{" + key + "}", name)
    return f"{text}. {B.STYLE}"


def timings(scenes, total=None):
    """Bildlaengen proportional zum gesprochenen Text, jede 3-5 s, Summe = total (Standard 90 s).
    Nach dem Voiceover wird mit der echten Audiolaenge neu gerechnet."""
    total = total or B.TARGET_SECONDS
    words = [len(s["narration"].split()) + 1 for s in scenes]   # +1 = Pause zwischen Saetzen
    durs = [0.0] * len(words)
    free = set(range(len(words)))
    left = total
    while free:
        scale = left / sum(words[i] for i in free)
        clamped = {i for i in free if not B.MIN_SHOT <= words[i] * scale <= B.MAX_SHOT}
        if not clamped:
            for i in free:
                durs[i] = words[i] * scale
            break
        for i in clamped:
            durs[i] = B.MIN_SHOT if words[i] * scale < B.MIN_SHOT else B.MAX_SHOT
            left -= durs[i]
        free -= clamped
    durs = [round(d, 2) for d in durs]
    rest = round(total - sum(durs), 2)                    # Rundungsrest auf ein freies Bild
    i = max(range(len(durs)), key=lambda k: B.MIN_SHOT + 0.05 < durs[k] < B.MAX_SHOT - 0.05)
    durs[i] = round(durs[i] + rest, 2)
    return durs


def tc(sec):
    return f"{int(sec // 60)}:{sec % 60:05.2f}"


def main():
    eps = []
    for f in sorted(HERE.glob("episodes_*.txt")):
        eps += parse(f)
    eps.sort(key=lambda e: e["episode"])
    assert [e["episode"] for e in eps] == list(range(1, 31)), "Folgen 1-30 erwartet"

    out_dir = HERE / "skripte"
    out_dir.mkdir(exist_ok=True)
    report = []
    for ep in eps:
        durs = timings(ep["scenes"])
        t = 0.0
        for i, (s, d) in enumerate(zip(ep["scenes"], durs), 1):
            s.update(shot=i, start=round(t, 2), duration=d, prompt=expand(s["scene"]))
            t += d
        ep["voiceover"] = " ".join(s["narration"] for s in ep["scenes"])
        ep["words"] = len(ep["voiceover"].split())
        ep["est_speech_seconds"] = round(ep["words"] / WORDS_PER_SEC, 1)
        ep["tiktok_caption"] = f"{ep['caption']} {' '.join(B.HASHTAGS)}"
        report.append((ep["episode"], len(ep["scenes"]), ep["words"], ep["est_speech_seconds"],
                       min(durs), max(durs)))

        md = [f"# {B.SERIES} – Folge {ep['episode']:02d}: {ep['title']}", "",
              f"**Hook (Text-Overlay 0–3 s):** {ep['hook']}  ",
              f"**TikTok-Caption:** {ep['tiktok_caption']}  ",
              f"**Länge:** 1:30 · **Bilder:** {len(ep['scenes'])} · **Wörter Voiceover:** {ep['words']}", "",
              "## Voiceover (deutsche Erzählerstimme)", "", ep["voiceover"], "",
              "## Shotlist & Flux-2-Pro-Prompts", ""]
        for s in ep["scenes"]:
            md += [f"### Bild {s['shot']:02d} · {tc(s['start'])} · {s['duration']:.1f} s",
                   f"**Sprecher:** {s['narration']}  ", f"**Prompt:** {s['prompt']}", ""]
        (out_dir / f"folge_{ep['episode']:02d}.md").write_text("\n".join(md), encoding="utf-8")

    manifest = {"series": B.SERIES, "image_model": B.IMAGE_MODEL, "image_params": B.IMAGE_PARAMS,
                "voice_id": B.VOICE_ID, "voice_alt": B.VOICE_ALT, "target_seconds": B.TARGET_SECONDS,
                "resolution": "1080x1920", "episodes": eps}
    (HERE / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")

    total = sum(r[1] for r in report)
    print("Folge  Bilder  Woerter  Sprechzeit  Shot min/max")
    for r in report:
        print(f"{r[0]:5d}  {r[1]:6d}  {r[2]:7d}  {r[3]:8.1f}s  {r[4]:.1f}/{r[5]:.1f}")
    print(f"Gesamt: {total} Bilder, ~{total * 0.15:.0f} Credits fuer Flux 2 Pro (0,15/Bild)")


if __name__ == "__main__":
    main()
