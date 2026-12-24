#!/usr/bin/env python3
"""Build a 16:9 YouTube beat video: clips cut on the beat, text on top, the beat as audio.

Example:
  python3 make_video.py --beat beats/midnight.mp3 --clips footage/ --title "Midnight" \
      --subtitle "Travis Scott Type Beat" --out out/midnight.mp4
"""
import argparse, json, os, random, subprocess, tempfile

import librosa
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_BOLD = os.path.join(HERE, "assets/fonts/InterDisplay-Bold.otf")
FONT_REG = os.path.join(HERE, "assets/fonts/Inter-Regular.otf")
W, H, FPS = 1920, 1080, 30
VIDEO_EXT = (".mp4", ".mov", ".mkv", ".webm", ".m4v")


def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "json", path], check=True, capture_output=True, text=True).stdout
    return float(json.loads(out)["format"]["duration"])


NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def detect_key(y, sr):
    """Krumhansl-Schmuckler key estimate from the harmonic part, e.g. 'C# min'."""
    chroma = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y), sr=sr).mean(axis=1)
    best = max(((np.corrcoef(chroma, np.roll(prof, i))[0, 1], f"{NOTES[i]} {name}")
                for prof, name in ((MAJOR, "maj"), (MINOR, "min")) for i in range(12)))
    return best[1]


def black_bars(path, length):
    """Crop that removes black borders (letterbox / pillarbox), e.g. 'crop=1080:920:0:500', or ''."""
    err = subprocess.run(["ffmpeg", "-ss", f"{length / 3:.2f}", "-i", path, "-t", "4", "-an",
                          "-vf", "cropdetect=limit=24:round=2:reset=0", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    found = [l.rsplit("crop=", 1)[1].split()[0] for l in err.splitlines() if "crop=" in l]
    return f"crop={found[-1]}," if found else ""


def analyse(beat):
    """Return (bpm, key, beat times in seconds, total length)."""
    y, sr = librosa.load(beat, sr=22050, mono=True)
    tempo, frames = librosa.beat.beat_track(y=y, sr=sr)
    bpm = float(np.atleast_1d(tempo)[0])
    return bpm, detect_key(y, sr), librosa.frames_to_time(frames, sr=sr).tolist(), len(y) / sr


def cut_points(beats, length, beats_per_cut, min_len=1.0):
    """Cut every `beats_per_cut` beats, starting at the first beat; segments cover 0..length."""
    pts = [0.0] + [t for t in beats[::beats_per_cut] if t > min_len]
    pts = [p for i, p in enumerate(pts) if i == 0 or p - pts[i - 1] >= min_len]
    if length - pts[-1] < min_len and len(pts) > 1:
        pts.pop()
    return list(zip(pts, pts[1:] + [length]))


def render_segments(segments, clips, tmp, rng):
    lens = {c: duration(c) for c in clips}
    crops = {c: black_bars(c, lens[c]) for c in clips}
    files, last = [], None
    for i, (a, b) in enumerate(segments):
        seg = b - a
        choices = [c for c in clips if c != last] or clips
        clip = rng.choice(choices)
        last = clip
        start = rng.uniform(0, max(0.0, lens[clip] - seg))
        out = os.path.join(tmp, f"seg{i:04d}.mp4")
        loop = ["-stream_loop", "-1"] if lens[clip] < seg else []
        run("ffmpeg", "-y", *loop, "-ss", f"{start:.3f}", "-i", clip, "-t", f"{seg:.3f}", "-an",
            "-vf", f"{crops[clip]}scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},setsar=1",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", out)
        files.append(out)
    return files


def text_file(tmp, name, text):
    p = os.path.join(tmp, name)
    with open(p, "w", encoding="utf-8") as f:
        f.write(text)
    return p.replace("\\", "/").replace(":", "\\:")


def overlay_filter(tmp, args, length, bpm):
    intro = 5.0  # seconds the big title stays in the middle
    fade = lambda t0, t1: (f"alpha='if(lt(t,{t0}+0.6),max(0,(t-{t0})/0.6),"
                           f"if(lt(t,{t1}-0.6),1,max(0,({t1}-t)/0.6)))'")
    f = [f"eq=brightness={-args.darken}:saturation=0.9", "vignette=PI/5",
         f"fade=t=in:st=0:d=0.8", f"fade=t=out:st={max(0, length - 2):.2f}:d=2"]
    title = text_file(tmp, "title.txt", args.title)
    f.append(f"drawtext=fontfile={FONT_BOLD}:textfile={title}:fontsize=128:fontcolor=white:"
             f"x=(w-text_w)/2:y=(h-text_h)/2-40:shadowcolor=black@0.6:shadowx=0:shadowy=4:"
             f"{fade(0.3, intro)}")
    lines = [s for s in [args.subtitle, f"{round(bpm)} BPM" + (f" · {args.key}" if args.key else "")
                         if args.show_bpm else None] if s]
    if lines:
        sub = text_file(tmp, "sub.txt", "   ·   ".join(lines).upper())
        f.append(f"drawtext=fontfile={FONT_REG}:textfile={sub}:fontsize=40:fontcolor=white@0.9:"
                 f"x=(w-text_w)/2:y=(h/2)+70:{fade(0.6, intro)}")
    f.append(f"drawtext=fontfile={FONT_BOLD}:textfile={title}:fontsize=44:fontcolor=white:"
             f"x=70:y=h-text_h-70:shadowcolor=black@0.6:shadowy=2:{fade(intro, length + 1)}")
    if args.tag:
        tag = text_file(tmp, "tag.txt", args.tag)
        f.append(f"drawtext=fontfile={FONT_REG}:textfile={tag}:fontsize=34:fontcolor=white@0.75:"
                 f"x=w-text_w-70:y=h-text_h-74:{fade(0.3, length + 1)}")
    return ",".join(f)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--beat", required=True, help="audio file (mp3/wav)")
    p.add_argument("--clips", required=True, help="folder with video clips")
    p.add_argument("--title", required=True, help="beat name, e.g. Midnight")
    p.add_argument("--subtitle", help='e.g. "Travis Scott Type Beat"')
    p.add_argument("--tag", default="prod. mudi.wav", help='producer tag, "" for none')
    p.add_argument("--key", help='override the detected key, e.g. "C# min"')
    p.add_argument("--bpm", type=float, help="override the detected BPM")
    p.add_argument("--show-bpm", action="store_true", help="show BPM and key under the title")
    p.add_argument("--beats-per-cut", type=int, default=8, help="cut every N beats (8 = 2 bars)")
    p.add_argument("--darken", type=float, default=0.06, help="0 = original brightness")
    p.add_argument("--seed", type=int, help="same seed = same clip choice")
    p.add_argument("--out", required=True)
    args = p.parse_args()

    clips = sorted(os.path.join(args.clips, f) for f in os.listdir(args.clips)
                   if f.lower().endswith(VIDEO_EXT))
    if not clips:
        raise SystemExit(f"No video clips in {args.clips}")
    bpm, key, beats, length = analyse(args.beat)
    args.key = args.key or key
    if args.bpm:
        bpm = args.bpm
    segments = cut_points(beats, length, args.beats_per_cut)
    print(f"{bpm:.0f} BPM, {args.key}, {length:.1f}s, {len(segments)} cuts from {len(clips)} clips")

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        files = render_segments(segments, clips, tmp, random.Random(args.seed))
        lst = os.path.join(tmp, "list.txt")
        with open(lst, "w") as f:
            f.writelines(f"file '{x}'\n" for x in files)
        run("ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-i", args.beat,
            "-map", "0:v", "-map", "1:a", "-vf", overlay_filter(tmp, args, length, bpm),
            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS),
            "-c:a", "aac", "-b:a", "320k", "-t", f"{length:.3f}", "-movflags", "+faststart", args.out)

    name = f"{args.subtitle} - \"{args.title}\"" if args.subtitle else f"\"{args.title}\""
    with open(os.path.splitext(args.out)[0] + ".txt", "w", encoding="utf-8") as f:
        f.write(f"Titel:\n{name} | prod. mudi.wav\n\n"
                f"Beschreibung:\n{args.title}\nBPM: {round(bpm)}" + (f"\nKey: {args.key}" if args.key else "") +
                "\nprod. mudi.wav\n")
    print("Fertig:", args.out)


if __name__ == "__main__":
    main()
