#!/usr/bin/env python3
"""Schneidet eine Folge lokal zusammen: deutsches Voiceover (Piper/Thorsten), Bilder mit Zoom,
TikTok-Untertitel, Hook-Text, dunkler Ambient-Sound. Ergebnis: MP4 1080x1920, 30 fps.

    python make_episode.py <manifest.json> <folge> <bilderordner> <arbeitsordner> <piper.onnx> <fonts> <ausgabe.mp4>
"""
import json, re, subprocess, sys, wave
from pathlib import Path

manifest, ep_no, img_dir, work, voice, fonts, out_mp4 = sys.argv[1:8]
ep_no, img_dir, work, fonts = int(ep_no), Path(img_dir), Path(work), Path(fonts)
work.mkdir(parents=True, exist_ok=True)
ep = next(e for e in json.load(open(manifest))["episodes"] if e["episode"] == ep_no)
PIPER = str(Path(sys.executable).with_name("piper"))
W, H, FPS = 1080, 1920, 30
MIN_SHOT, MAX_SHOT, GAP = 3.0, 5.0, 0.6


def run(*cmd, inp=None):
    subprocess.run(cmd, input=inp, check=True, capture_output=True, text=inp is not None)


def wav_len(p):
    with wave.open(str(p)) as w:
        return w.getnframes() / w.getframerate()


# 1) Sprecher pro Bild: so passt jedes Bild exakt zu seinem Satz
shots = []
for s in ep["scenes"]:
    raw, vo = work / f"raw_{s['shot']:02d}.wav", work / f"vo_{s['shot']:02d}.wav"
    if not vo.exists():
        run(PIPER, "-m", voice, "-f", str(raw), "--length-scale", "1.12", "--sentence-silence", "0.25",
            inp=s["narration"])
        # etwas tiefer und voller: Pitch -1,2 Halbtoene bei gleicher Laenge, Bass, Kompressor
        run("ffmpeg", "-y", "-i", str(raw), "-af",
            "asetrate=22050*0.933,aresample=44100,atempo=1.0718,bass=g=4:f=110,"
            "acompressor=threshold=-18dB:ratio=3:makeup=3,loudnorm=I=-15:TP=-1.5", "-ar", "44100", str(vo))
    speech = wav_len(vo)
    dur = max(MIN_SHOT, speech + GAP)
    shots.append({**s, "speech": speech, "dur": round(dur, 3)})

total = sum(x["dur"] for x in shots)
t = 0.0
for x in shots:
    x["start"] = t
    t += x["dur"]
print(f"Laenge: {total:.1f}s, Bilder: {len(shots)}, laengstes: {max(x['dur'] for x in shots):.1f}s")

# 2) Voiceover-Spur: jeder Satz auf seine Bildlaenge aufgefuellt
lst = work / "vo_list.txt"
parts = []
for x in shots:
    p = work / f"vop_{x['shot']:02d}.wav"
    run("ffmpeg", "-y", "-i", str(work / f"vo_{x['shot']:02d}.wav"), "-af", f"apad=whole_dur={x['dur']}",
        "-ar", "44100", "-ac", "2", str(p))
    parts.append(f"file '{p}'")
lst.write_text("\n".join(parts))
voice_track = work / "voiceover.wav"
run("ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(voice_track))

# 3) Bild-Clips mit langsamem Zoom (abwechselnd rein/raus, leichter Schwenk)
clips = []
for i, x in enumerate(shots):
    c = work / f"clip_{x['shot']:02d}.mp4"
    n = round(x["dur"] * FPS)
    z = f"1.0+0.12*on/{n}" if i % 2 == 0 else f"1.12-0.12*on/{n}"
    px = "iw/2-(iw/zoom/2)" + ("+on*0.6" if i % 3 == 1 else "")
    vf = (f"scale={W * 2}:{H * 2}:force_original_aspect_ratio=increase,crop={W * 2}:{H * 2},"
          f"zoompan=z='{z}':x='{px}':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={FPS},"
          f"eq=contrast=1.06:saturation=1.08,vignette=PI/5,format=yuv420p")
    run("ffmpeg", "-y", "-loop", "1", "-i", str(img_dir / f"bild_{x['shot']:02d}.png"), "-vf", vf,
        "-frames:v", str(n), "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-r", str(FPS), str(c))
    clips.append(f"file '{c}'")
(work / "clips.txt").write_text("\n".join(clips))
video = work / "video.mp4"
run("ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(work / "clips.txt"), "-c", "copy", str(video))


# 4) Untertitel im TikTok-Stil (2-4 Woerter pro Einblendung) + Hook-Text
def ass_t(sec):
    cs = int(round(sec * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def esc(s):
    return s.replace("{", "(").replace("}", ")")


ass = ["[Script Info]", "ScriptType: v4.00+", f"PlayResX: {W}", f"PlayResY: {H}", "WrapStyle: 0", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, "
       "Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, "
       "MarginL, MarginR, MarginV, Encoding",
       "Style: Sub,Montserrat Black,104,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,7,3,2,"
       "80,80,560,1",
       "Style: Hook,Montserrat Black,84,&H0000E5FF,&H000000FF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,8,4,8,"
       "70,70,260,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
ass.append(f"Dialogue: 1,{ass_t(0)},{ass_t(3.0)},Hook,,0,0,0,,{{\\fad(150,250)}}{esc(ep['hook']).upper()}")
for x in shots:
    words = x["narration"].split()
    chunks, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) >= 3 or re.search(r"[.!?,:]$", w):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)
    chars = [sum(len(w) for w in c) + 2 for c in chunks]
    t0 = x["start"]
    for c, n in zip(chunks, chars):
        d = x["speech"] * n / sum(chars)
        text = esc(" ".join(c)).upper()
        ass.append(f"Dialogue: 0,{ass_t(t0)},{ass_t(t0 + d)},Sub,,0,0,0,,{{\\fscx92\\fscy92\\t(0,90,\\fscx100\\fscy100)}}{text}")
        t0 += d
sub = work / "subs.ass"
sub.write_text("\n".join(ass), encoding="utf-8")

# 5) Dunkler Ambient-Teppich (selbst erzeugt, keine fremde Musik) + Endmischung
bed = work / "ambient.wav"
run("ffmpeg", "-y", "-f", "lavfi", "-i", f"anoisesrc=color=brown:amplitude=0.6:d={total}",
    "-f", "lavfi", "-i", f"sine=f=55:d={total}", "-f", "lavfi", "-i", f"sine=f=82.4:d={total}",
    "-filter_complex", "[0]lowpass=f=300,volume=0.35[n];[1]volume=0.25,tremolo=f=0.15:d=0.6[a];"
    "[2]volume=0.12,tremolo=f=0.11:d=0.7[b];[n][a][b]amix=inputs=3:normalize=0,"
    f"afade=t=in:d=1.5,afade=t=out:st={total - 2}:d=2,volume=0.5", "-ac", "2", "-ar", "44100", str(bed))

run("ffmpeg", "-y", "-i", str(video), "-i", str(voice_track), "-i", str(bed), "-filter_complex",
    f"[0:v]ass={sub}:fontsdir={fonts},format=yuv420p[v];"
    "[2:a]volume=0.22[bg];[1:a][bg]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5,"
    "alimiter=limit=0.95[a]",
    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high",
    "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
    "-t", f"{total:.3f}", out_mp4)
print("Fertig:", out_mp4)
