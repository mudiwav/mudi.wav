#!/usr/bin/env python3
"""Build a 16:9 YouTube type-beat video: beat-synced scenes or visualizer, bold text, the beat as audio.

Examples:
  # with footage: the best action scenes, about 15 s in total, looped over the beat
  python3 make_video.py --beat "#12 (D 94BPM).wav" --clips footage/ --title "Asphalt" \
      --artists "Artist A x Artist B" --out out/asphalt.mp4
  # without footage: dark visualizer background
  python3 make_video.py --beat beat.wav --title "Asphalt" --artists "Artist A" --out out/asphalt.mp4

BPM and key are read from the file name ("#12 (D 94BPM)", "21_106BPM_D_MINOR") and detected otherwise.
"""
import argparse, json, os, random, re, subprocess, tempfile

import librosa
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = {k: os.path.join(HERE, "assets/fonts", f) for k, f in {
    "display": "Anton-Regular.ttf", "label": "BebasNeue-Regular.ttf", "body": "Inter-Regular.otf"}.items()}
W, H, FPS = 1920, 1080, 30
BAR = 92  # height of the cinematic black bars
VIDEO_EXT = (".mp4", ".mov", ".mkv", ".webm", ".m4v")
NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def run(*cmd):
    p = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if p.returncode:
        raise SystemExit(p.stderr[-3000:])


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "json", path], check=True, capture_output=True, text=True).stdout
    return float(json.loads(out)["format"]["duration"])


# ---------- analysis ----------
def from_name(path):
    """(bpm, root, mode) from names like '#12 (D 94BPM).wav', '21_106BPM_D_MINOR.wav'; None where missing."""
    name = os.path.basename(path)
    bpm = re.search(r"(\d{2,3})\s*BPM", name, re.I)
    key = re.search(r"(?:^|[\s_(])([A-G][#b]?)(?:[\s_]+(MINOR|MAJOR|min|maj)(?=[\s_).]|$))?(?=[\s_).]|$)", name, re.I)
    mode = key and key.group(2) and ("maj" if key.group(2).lower().startswith("maj") else "min")
    return (float(bpm.group(1)) if bpm else None), (key.group(1).upper() if key else None), mode or None


def detect_key(y, sr, root=None):
    """Krumhansl-Schmuckler key estimate, e.g. 'C# min'; with root given only major/minor is chosen."""
    chroma = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y), sr=sr).mean(axis=1)
    roots = [NOTES.index(root.replace("Db", "C#").replace("Eb", "D#").replace("Gb", "F#")
                         .replace("Ab", "G#").replace("Bb", "A#"))] if root else range(12)
    best = max(((np.corrcoef(chroma, np.roll(prof, i))[0, 1], f"{NOTES[i]} {name}")
                for prof, name in ((MAJOR, "maj"), (MINOR, "min")) for i in roots))
    return best[1]


def analyse(beat, bpm=None, key=None, root=None):
    """Return (bpm, key, first beat in seconds, length)."""
    y, sr = librosa.load(beat, sr=22050, mono=True)
    tempo, frames = librosa.beat.beat_track(y=y, sr=sr, start_bpm=bpm or 120, tightness=400 if bpm else 100)
    bpm = bpm or float(np.atleast_1d(tempo)[0])
    times = librosa.frames_to_time(frames, sr=sr)
    spb = 60 / bpm
    # phase of the beat grid: the offset that best matches the tracked beats
    first = float(np.median(np.mod(times, spb))) if len(times) else 0.0
    return bpm, key or detect_key(y, sr, root), first, len(y) / sr


# ---------- footage ----------
def black_bars(path, length):
    """Crop that removes black borders (letterbox / pillarbox), e.g. 'crop=1080:920:0:500,', or ''."""
    err = subprocess.run(["ffmpeg", "-ss", f"{length / 3:.2f}", "-i", path, "-t", "4", "-an",
                          "-vf", "cropdetect=limit=24:round=2:reset=0", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    found = [l.rsplit("crop=", 1)[1].split()[0] for l in err.splitlines() if "crop=" in l]
    return f"crop={found[-1]}," if found else ""


def scene_plan(length, first, spb, scene_sec):
    """Cut points on bar lines, each scene about scene_sec long (whole bars)."""
    bar = 4 * spb
    bars = max(1, round(scene_sec / bar))
    pts = [0.0]
    t = first + bars * bar
    while t < length - bar:
        pts.append(t)
        t += bars * bar
    return list(zip(pts, pts[1:] + [length]))


def best_scenes(path, length, seg):
    """Non-overlapping windows of seg seconds as (score, start), most movement first."""
    fps, w, h = 4, 96, 54
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-an", "-vf", f"fps={fps},scale={w}:{h},format=gray",
                          "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32)
    if len(frames) < 3 or length <= seg:
        return [(0.0, 0.0)]
    move = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))
    move = np.minimum(move, np.percentile(move, 90))      # hard cuts must not dominate
    move[frames[1:].mean(axis=(1, 2)) < 12] = 0           # skip black frames
    starts = np.arange(0, length - seg, 0.5)
    scored = sorted(((float(move[int(t * fps):int((t + seg) * fps)].mean()), float(t)) for t in starts), reverse=True)
    picked = []
    for score, t in scored:
        if all(abs(t - p) >= seg for _, p in picked):
            picked.append((score, t))
    return picked


def scene_pool(clips, lens, seg, n, rng):
    """The best scene of every clip first, then the second best, ... up to n scenes, in mixed order."""
    ranked = {c: best_scenes(c, lens[c], seg) for c in clips}
    pool = []
    for rank in range(max(map(len, ranked.values()))):
        row = sorted(((ranked[c][rank], c) for c in clips if rank < len(ranked[c])), reverse=True)
        pool += [(c, t) for (_, t), c in row]
    pool = pool[:n]
    rng.shuffle(pool)
    return pool


def render_footage(segments, clips, n_scenes, tmp, rng):
    """A small pool of scenes (clip, start), cycled over the segments."""
    lens = {c: duration(c) for c in clips}
    crops = {c: black_bars(c, lens[c]) for c in clips}
    longest = max(b - a for a, b in segments)
    pool = scene_pool(clips, lens, longest, n_scenes, rng)
    for c, t in pool:
        print(f"  scene: {os.path.basename(c)} @ {t:.1f}s")
    files, done = [], {}
    for i, (a, b) in enumerate(segments):
        clip, start = pool[i % len(pool)]
        frames = round(b * FPS) - round(a * FPS)          # whole frames, so cuts never drift off the beat
        have = (i % len(pool), frames)
        if have not in done:
            out = done[have] = os.path.join(tmp, f"seg{i:04d}.mp4")
            loop = ["-stream_loop", "-1"] if lens[clip] < start + frames / FPS else []
            run("ffmpeg", "-y", *loop, "-ss", f"{start:.3f}", "-i", clip, "-an",
                "-vf", f"{crops[clip]}scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,"
                       f"crop={W}:{H},fps={FPS},setsar=1",
                "-frames:v", str(frames), "-c:v", "libx264", "-preset", "veryfast", "-crf", "15",
                "-pix_fmt", "yuv420p", out)
        files.append(done[have])
    lst = os.path.join(tmp, "list.txt")
    with open(lst, "w") as f:
        f.writelines(f"file '{x}'\n" for x in files)
    return lst


# ---------- text and effects ----------
def esc(path):
    return path.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


class Text:
    def __init__(self, tmp):
        self.tmp, self.n = tmp, 0

    def __call__(self, text, font, size, x, y, color="white", alpha="1", extra=""):
        self.n += 1
        p = os.path.join(self.tmp, f"t{self.n}.txt")
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)
        return (f"drawtext=fontfile={esc(FONT[font])}:textfile={esc(p)}:fontsize={size}:"
                f"fontcolor={color}:x={x}:y={y}:alpha='{alpha}'{extra}")


def window(t0, t1, fade=0.5):
    """Alpha expression: fade in at t0, fade out at t1."""
    return (f"if(lt(t\\,{t0:.2f})\\,0\\,if(lt(t\\,{t0 + fade:.2f})\\,(t-{t0:.2f})/{fade}\\,"
            f"if(lt(t\\,{t1 - fade:.2f})\\,1\\,if(lt(t\\,{t1:.2f})\\,({t1:.2f}-t)/{fade}\\,0))))")


def spaced(s):
    return "\u2009".join(s.upper())


def overlay(tmp, a, length, bpm, key, first, cuts, footage):
    T = Text(tmp)
    intro, outro = min(7.0, length / 3), max(length - 7.0, length * 2 / 3)
    title = f"\u201c{a.title.upper()}\u201d"
    info = f"{round(bpm)} BPM  \u2022  {key.upper()}"
    sub = f"{a.artists.upper()} TYPE BEAT" if a.artists else "TYPE BEAT"

    f = []
    if footage:
        f += [f"eq=contrast=1.12:brightness={-a.darken}:saturation=0.85",
              "curves=r='0/0 0.5/0.47 1/1':b='0/0.03 0.5/0.53 1/1'"]
    # glitch + flash on every scene cut
    hit = "+".join(f"between(t\\,{c:.3f}\\,{c + 0.12:.3f})" for c in cuts) or "0"
    f += [f"rgbashift=rh=-14:bh=14:enable='{hit}'", f"eq=brightness=0.25:enable='{hit}'",
          "noise=alls=6:allf=t", "vignette=PI/4.5",
          f"drawbox=x=0:y=0:w=iw:h={BAR}:color=black:t=fill",
          f"drawbox=x=0:y=ih-{BAR}:w=iw:h={BAR}:color=black:t=fill"]
    # intro and outro: big title in the middle, standing still
    for t0, t1 in ((0.2, intro), (outro, length - 0.3)):
        f.append(T(title, "display", 170, "(w-text_w)/2", "(h-text_h)/2",
                   alpha=window(t0, t1), extra=":shadowcolor=black@0.7:shadowx=0:shadowy=6"))
        f.append(T(info, "label", 48, "(w-text_w)/2", "h/2+140", color="white@0.85",
                   alpha=window(t0 + 0.4, t1)))
        f.append(f"drawbox=x=(iw-160)/2:y=ih/2+122:w=160:h=4:color=white@0.85:t=fill:"
                 f"enable='between(t\\,{t0 + 0.4:.2f}\\,{t1:.2f})'")
    # always on: info in the bars (the type-beat line only goes into the YouTube title, not the video)
    mid = window(intro - 0.3, outro + 0.3)
    f.append(T(info, "label", 40, "w-text_w-60", f"({BAR}-text_h)/2", color="white@0.8", alpha=mid))
    f.append(T(title, "label", 40, "60", f"h-{BAR}+({BAR}-text_h)/2", alpha=mid))
    if a.tag:
        f.append(T(a.tag.upper(), "label", 40, "(w-text_w)/2", f"h-{BAR}+({BAR}-text_h)/2",
                   color="white@0.8", alpha=window(0.5, length + 1)))
    f += ["fade=t=in:st=0:d=0.6", f"fade=t=out:st={length - 1.5:.2f}:d=1.5"]
    return ",".join(f)


def plain_overlay(tmp, a, length, bpm, key):
    """Still text on black for the whole video: title, BPM and key, producer tag."""
    T = Text(tmp)
    f = [T(f"\u201c{a.title.upper()}\u201d", "display", 170, "(w-text_w)/2", "(h-text_h)/2",
           extra=":shadowcolor=black@0.7:shadowx=0:shadowy=6"),
         "drawbox=x=(iw-160)/2:y=ih/2+122:w=160:h=4:color=white@0.85:t=fill",
         T(f"{round(bpm)} BPM  \u2022  {key.upper()}", "label", 48, "(w-text_w)/2", "h/2+140", color="white@0.85")]
    if a.tag:
        f.append(T(a.tag.upper(), "label", 40, "(w-text_w)/2", f"h-{BAR}+({BAR}-text_h)/2", color="white@0.8"))
    return ",".join(f + ["fade=t=in:st=0:d=0.6", f"fade=t=out:st={length - 1.5:.2f}:d=1.5"])


def footage_overlay(tmp, a, length, bpm, key, loop_starts):
    """Graded, sharp footage with cinematic bars and the still text on top; short glitch when the loop restarts."""
    hit = "+".join(f"between(t\\,{c:.3f}\\,{c + 0.12:.3f})" for c in loop_starts) or "0"
    return (f"eq=contrast=1.1:brightness={-a.darken}:saturation=0.85,rgbashift=rh=-14:bh=14:enable='{hit}',"
            f"vignette=PI/5,drawbox=x=0:y=0:w=iw:h={BAR}:color=black:t=fill,"
            f"drawbox=x=0:y=ih-{BAR}:w=iw:h={BAR}:color=black:t=fill,") + plain_overlay(tmp, a, length, bpm, key)


# ---------- generated background (no footage) ----------
SMOKE = ("128+30*(sin(X/41+T*0.30)+sin((X+Y)/57-T*0.20)+sin((Y-X/2)/33+T*0.25)"
         "+sin(hypot(X-240\\,Y-135)/19-T*0.5))")


def visual_inputs(length):
    return ["-f", "lavfi", "-i", f"gradients=s=480x270:c0=0x070709:c1=0x2a0a10:c2=0x0a1424:c3=0x050506:"
                                  f"n=4:speed=0.006:type=radial:r={FPS}:d={length:.3f}",
            "-f", "lavfi", "-i", f"nullsrc=s=480x270:r={FPS}:d={length:.3f},geq=lum='{SMOKE}':cb=128:cr=128"]


def visual_graph(length, bpm, first):
    """Dark moving gradient + smoke, a beat-reactive line figure after the intro, brightness pulse on the beat."""
    intro = min(7.0, length / 3)
    outro = max(length - 7.0, length * 2 / 3)
    spb = 60 / bpm
    return (f"[1:v]format=gray,gblur=sigma=10,scale={W}:{H},curves=all='0/0 0.55/0.08 1/0.45'[smoke];"
            # heavy blur: the radial gradient sometimes shrinks to a small target-like ring
            f"[0:v]format=yuv444p,gblur=sigma=45,scale={W}:{H}:flags=bicubic,format=yuv420p[grad];"
            f"[grad][smoke]blend=all_mode=screen:all_opacity=0.6[base];"
            f"[2:a]avectorscope=s=900x900:mode=lissajous_xy:draw=line:rc=255:gc=255:bc=255:ac=255:"
            f"rf=40:gf=40:bf=40:af=40:zoom=1.5:rate={FPS},format=rgba,gblur=sigma=1.2,"
            f"fade=t=in:st={intro:.2f}:d=1.5:alpha=1,fade=t=out:st={outro - 1.5:.2f}:d=1.5:alpha=1[sc];"
            f"[base][sc]overlay=(W-w)/2:(H-h)/2:format=auto:shortest=1,"
            f"eq=brightness='0.06*exp(-8*mod(max(t-{first:.3f}\\,0)\\,{spb:.4f}))':eval=frame[bg];")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--beat", required=True, help="audio file (wav/mp3)")
    p.add_argument("--clips", help="folder with video clips; without it a visualizer background is used")
    p.add_argument("--plain", action="store_true", help="still text on black, no footage or animation")
    p.add_argument("--title", required=True, help="beat name, e.g. Asphalt")
    p.add_argument("--artists", help='e.g. "Artist A x Artist B" -> ARTIST A X ARTIST B TYPE BEAT')
    p.add_argument("--tag", default="prod. mudi.wav", help='producer tag, "" for none')
    p.add_argument("--bpm", type=float, help="override BPM (else file name, else detected)")
    p.add_argument("--key", help='override key, e.g. "C# min"')
    p.add_argument("--scene-sec", type=float, default=2.5, help="target scene length (rounded to whole bars)")
    p.add_argument("--scenes", type=int, default=6, help="scenes in the loop (6 x 1 bar is about 15 s)")
    p.add_argument("--darken", type=float, default=0.05)
    p.add_argument("--seed", type=int)
    p.add_argument("--preview", type=float, help="render only the first N seconds")
    p.add_argument("--out", required=True)
    a = p.parse_args()

    nb, root, mode = from_name(a.beat)
    collab = re.search(r"collab[\s_]+([A-Za-z0-9._]+?)(?:\.\w+)?$", os.path.basename(a.beat), re.I)
    if collab and a.tag == "prod. mudi.wav":
        a.tag = f"prod. mudi.wav x {collab.group(1)}"
    key = a.key or (f"{root} {mode}" if root and mode else None)
    bpm, key, first, length = analyse(a.beat, a.bpm or nb, key, root)
    if a.preview:
        length = min(length, a.preview)
    segments = scene_plan(length, first, 60 / bpm, a.scene_sec)
    cuts = [s for s, _ in segments[1:]]
    print(f"{bpm:.0f} BPM, {key}, {length:.1f}s, {len(segments)} scenes")

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        if a.clips:
            clips = sorted(os.path.join(a.clips, f) for f in os.listdir(a.clips) if f.lower().endswith(VIDEO_EXT))
            if not clips:
                raise SystemExit(f"No video clips in {a.clips}")
            lst = render_footage(segments, clips, a.scenes, tmp, random.Random(a.seed))
            inputs = ["-f", "concat", "-safe", "0", "-i", lst]
            graph = f"[0:v]{footage_overlay(tmp, a, length, bpm, key, cuts[a.scenes - 1::a.scenes])}[v]"
        elif a.plain:
            inputs = ["-f", "lavfi", "-i", f"color=c=black:s={W}x{H}:r={FPS}:d={length:.3f}"]
            graph = f"[0:v]{plain_overlay(tmp, a, length, bpm, key)}[v]"
        else:
            inputs = visual_inputs(length)
            graph = visual_graph(length, bpm, first) + f"[bg]{overlay(tmp, a, length, bpm, key, first, cuts, False)}[v]"
        audio = "1:a" if a.clips or a.plain else "2:a"
        run("ffmpeg", "-y", *inputs, "-i", a.beat, "-filter_complex", graph, "-map", "[v]", "-map", audio,
            "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M", "-pix_fmt", "yuv420p", "-r", str(FPS),
            "-c:a", "aac", "-b:a", "320k", "-t", f"{length:.3f}", "-movflags", "+faststart", a.out)

    sub = f"{a.artists} Type Beat" if a.artists else "Type Beat"
    tags = [t.strip() for t in re.split(r"\s+[xX]\s+", a.artists or "") if t.strip()]
    with open(os.path.splitext(a.out)[0] + ".txt", "w", encoding="utf-8") as f:
        f.write(f"TITEL\n{sub} - \"{a.title}\" | {a.tag or 'prod. mudi.wav'}\n\n"
                f"BESCHREIBUNG\n\"{a.title}\" | {sub}\n{round(bpm)} BPM | {key}\n{a.tag or 'prod. mudi.wav'}\n\n"
                "TAGS\n" + ", ".join([f"{t} type beat" for t in tags] +
                                      ["deutschrap type beat", "deutschrap beat", "mudi.wav"]) + "\n")
    print("Fertig:", a.out)


if __name__ == "__main__":
    main()
