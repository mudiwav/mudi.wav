#!/usr/bin/env python3
"""Endschnitt der libanesischen Fassung: neue Stimmen auf das bearbeitete Video legen, Szenen bei Bedarf
leicht strecken (arabische Saetze sind laenger), deutsche Untertitel unten, Export 1080x1920 fuer TikTok.

    python assemble.py script.json auswahl.json stimmen/ video_fixed.mp4 original.mp4 fonts/ arbeit/ ausgabe.mp4
"""
import json, subprocess, sys
from pathlib import Path

script, choice = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
vdir, vfixed, vorig, fonts, work, out = (Path(sys.argv[3]), sys.argv[4], sys.argv[5], Path(sys.argv[6]),
                                         Path(sys.argv[7]), sys.argv[8])
work.mkdir(parents=True, exist_ok=True)
ENDCARD, TOTAL = 37.37, 41.4
TAIL, TEMPO = 0.30, 0.97   # Saetze leicht gebremst, damit man alles versteht
MAX_SLOW = 1.3              # mehr Zeitlupe sieht man; Rest wird per Hin-und-zurueck-Loop verlaengert
CUTS = [3.93, 8.63, 11.5, 14.17, 16.97, 22.5, 24.5, 25.0, 26.5, 27.0, 31.83, 36.5]


def run(*c):
    subprocess.run(c, check=True, capture_output=True)


def dur(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)],
                                capture_output=True, text=True, check=True).stdout)


# Stimmfarbe je Figur: etwas Raum, Praesenz, Kompression -> klingt nach Szene statt nach Studio
FX = {
    "vater":   "highpass=f=70,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3000:t=q:w=1.2:g=3",
    "mutter":  "highpass=f=90,equalizer=f=2800:t=q:w=1.2:g=3.5",
    "rami":    "highpass=f=80,equalizer=f=3200:t=q:w=1.2:g=3",
    "yusuf":   "highpass=f=80,equalizer=f=250:t=q:w=1:g=1.5,equalizer=f=3000:t=q:w=1.2:g=2",
    "tochter": "highpass=f=120,equalizer=f=3500:t=q:w=1.2:g=2",
}
COMMON = ("acompressor=threshold=-20dB:ratio=3.5:attack=5:release=80:makeup=4,"
          "aecho=0.9:0.7:19|37:0.08|0.05,loudnorm=I=-14:TP=-1.5:LRA=11")

lines = script["lines"]
starts = [l["start"] for l in lines]
bounds = [0.0] + starts[1:] + [ENDCARD]
segs = []
t_new = 0.0
for i, ln in enumerate(lines):
    raw = vdir / choice[str(ln["id"])]["file"]
    trimmed = work / f"v{ln['id']:02d}_trim.wav"
    # Stille am Anfang/Ende entfernen
    run("ffmpeg", "-y", "-i", str(raw), "-af",
        "silenceremove=start_periods=1:start_threshold=-42dB,areverse,"
        "silenceremove=start_periods=1:start_threshold=-42dB,areverse,"
        "silenceremove=stop_periods=-1:stop_duration=0.32:stop_threshold=-40dB:stop_silence=0.28",
        "-ar", "44100", str(trimmed))
    d = dur(trimmed)
    a, b = bounds[i], bounds[i + 1]
    seg_len = b - a
    lead = ln["start"] - a                           # Sprechbeginn relativ zum Szenenanfang
    room = seg_len - lead - TAIL
    tempo = TEMPO
    d2 = d / tempo
    need = lead + d2 + TAIL
    slow = min(MAX_SLOW, max(1.0, need / seg_len))
    extra = max(0.0, need - seg_len * slow)          # Rest per Loop
    # Loop-Punkt: Ende des laengsten schnittfreien Stuecks in der Szene
    pts = sorted({a, b, *[c for c in CUTS if a < c < b]})
    s0, s1 = max(zip(pts, pts[1:]), key=lambda q: q[1] - q[0])
    lp = s1 - 0.08
    half = extra / 2 / slow                          # Quellzeit je Richtung
    if half > (lp - s0) * 0.9:
        half = (lp - s0) * 0.9
        slow = need / (seg_len + 2 * half)           # Rest doch als Zeitlupe
    factor = (seg_len + 2 * half) * slow / seg_len
    proc = work / f"v{ln['id']:02d}_fx.wav"
    run("ffmpeg", "-y", "-i", str(trimmed), "-af", f"atempo={tempo:.4f},{FX[ln['who']]},{COMMON}",
        "-ar", "44100", "-ac", "2", str(proc))
    segs.append(dict(id=ln["id"], a=a, b=b, factor=factor, slow=slow, lp=lp, half=half, new_start=t_new, voice_at=t_new + lead * factor,
                     voice_len=dur(proc), proc=proc, de=ln["de"]))
    print(f"Zeile {ln['id']:2d}: Stimme {d:.2f}s -> Zeitlupe x{slow:.2f}, Loop 2x{half:.2f}s, Szene x{factor:.2f}")
    t_new += seg_len * factor
end_new = t_new
final_len = end_new + (TOTAL - ENDCARD)
print(f"Neue Laenge: {final_len:.1f}s (Original {TOTAL}s)")

# Untertitel (Deutsch, unten, ueber dem TikTok-Wasserzeichen)
def ts(s):
    cs = int(round(s * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"

ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 0", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, "
       "Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, "
       "MarginR, MarginV, Encoding",
       "Style: DE,Montserrat ExtraBold,56,&H00FFFFFF,&H000000FF,&H00000000,&H90000000,-1,0,0,0,100,100,0,0,1,5,2,2,"
       "70,70,470,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
for k, s in enumerate(segs):
    nxt = segs[k + 1]["voice_at"] if k + 1 < len(segs) else end_new
    end = min(nxt - 0.02, s["voice_at"] + s["voice_len"] + 0.35)
    ass.append(f"Dialogue: 0,{ts(s['voice_at'])},{ts(end)},DE,,0,0,0,,{{\\fad(80,80)}}{s['de']}")
sub = work / "de.ass"
sub.write_text("\n".join(ass), encoding="utf-8")

# Video: Szenen strecken, Abspann anhaengen, auf 1080x1920
fc, labels = [], []
for k, s in enumerate(segs):
    mi = ",minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:vsbmc=1" if s["slow"] > 1.03 else ""
    sl = f"setpts=(PTS-STARTPTS)*{s['slow']:.4f}"
    if s["half"] > 0.04:
        lp, h = s["lp"], s["half"]
        fc.append(f"[0:v]trim=start={s['a']}:end={lp},{sl}[p{k}a]")
        fc.append(f"[0:v]trim=start={lp - h}:end={lp},{sl},reverse[p{k}b]")
        fc.append(f"[0:v]trim=start={lp - h}:end={lp},{sl}[p{k}c]")
        fc.append(f"[0:v]trim=start={lp}:end={s['b']},{sl}[p{k}d]")
        fc.append(f"[p{k}a][p{k}b][p{k}c][p{k}d]concat=n=4:v=1:a=0{mi}[s{k}]")
    else:
        fc.append(f"[0:v]trim=start={s['a']}:end={s['b']},{sl}{mi}[s{k}]")
    labels.append(f"[s{k}]")
fc.append(f"[0:v]trim=start={ENDCARD},setpts=PTS-STARTPTS[se]")
labels.append("[se]")
fc.append("".join(labels) + f"concat=n={len(labels)}:v=1:a=0,fps=30,"
          "scale=1080:1965:flags=lanczos,crop=1080:1920:0:22,"
          f"ass={sub}:fontsdir={fonts},format=yuv420p[v]")

# Audio: Stimmen an ihre Stellen, leiser Raumklang, Original-Abspann-Ton
inputs = ["-i", vfixed, "-i", vorig]
amix = []
for k, s in enumerate(segs):
    inputs += ["-i", str(s["proc"])]
    ms = int(s["voice_at"] * 1000)
    fc.append(f"[{k + 2}:a]adelay={ms}|{ms}[a{k}]")
    amix.append(f"[a{k}]")
fc.append(f"[1:a]atrim=start={ENDCARD},asetpts=PTS-STARTPTS,adelay={int(end_new * 1000)}|{int(end_new * 1000)}[ae]")
amix += ["[ae]"]
fc.append("".join(amix) + f"amix=inputs={len(amix)}:normalize=0:duration=longest,"
          f"atrim=end={final_len:.3f},alimiter=limit=0.95[a]")

run("ffmpeg", "-y", *inputs, "-filter_complex", ";".join(fc), "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-r", "30",
    "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-movflags", "+faststart", "-t", f"{final_len:.3f}", out)
print("Fertig:", out)
