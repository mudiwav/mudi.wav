"""Baut aus einer Szenen-Datei ein fertiges TikTok-Video (1080x1920).

Aufruf:  python3 tiktok/build.py tiktok/folge1_doener

Erwartet im Folgen-Ordner:
  szenen.json            Drehbuch mit Zeilen, Gefühlen, Sounds, Bewegung
  bilder/szene_NN.png    ein Bild pro Szene (.png/.jpg/.webp), oder szene_NN.mp4 als echter Clip
Fehlt ein Bild, wird eine Platzhalter-Karte eingesetzt.
Ergebnis: <ordner>/out/video.mp4
"""
import json, math, os, shutil, subprocess, sys, textwrap, wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, SR = 1080, 1920, 30, 48000
HERE = Path(__file__).resolve().parent
FONT = HERE / 'fonts' / 'Anton-Regular.ttf'
MODELS = Path(os.environ.get('TTS_MODELS', HERE / '.models'))
MODEL_URL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-de_DE-{}.tar.bz2'

# Stimme je Figur: Modell, Sprecher-ID, Tonhöhe in Halbtönen, Tempo
VOICES = {
    'BENNI':  ('thorsten_emotional-medium', 4, 3.0, 1.08),
    'KUMPEL': ('thorsten-high', 0, 2.5, 1.05),
    'MAMA':   ('eva_k-x_low', 0, 0.0, 0.98),
    'PAPA':   ('karlsson-low', 0, -1.0, 1.0),
    'FEUER':  ('thorsten_emotional-medium', 1, -1.5, 1.05),
    'DOENER': ('pavoque-low', 0, -1.0, 0.88),
}
EMO_SID = {'wuetend': 1, 'schreien': 1, 'fluestern': 7, 'ueberrascht': 6, 'muede': 5}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'Fehler bei: {" ".join(map(str, cmd))}\n{r.stderr[-2000:]}')


def read_wav(p):
    with wave.open(str(p)) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        return a.reshape(-1, w.getnchannels()).mean(1)


def write_wav(p, a):
    a = np.clip(a, -1, 1)
    with wave.open(str(p), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes())


# ---------- Stimmen ----------
_tts = {}


def ensure_models():
    MODELS.mkdir(parents=True, exist_ok=True)
    for name in sorted({v[0] for v in VOICES.values()}):
        if not (MODELS / f'vits-piper-de_DE-{name}').exists():
            print(f'Lade Stimme {name} …', flush=True)
            arc = MODELS / f'{name}.tar.bz2'
            run(['curl', '-sfL', '-o', arc, MODEL_URL.format(name)])
            run(['tar', 'xjf', arc, '-C', MODELS])
            arc.unlink()

def tts_engine(name):
    if name not in _tts:
        import sherpa_onnx
        d = MODELS / f'vits-piper-de_DE-{name}'
        cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
            vits=sherpa_onnx.OfflineTtsVitsModelConfig(
                model=str(d / f'de_DE-{name}.onnx'), tokens=str(d / 'tokens.txt'),
                data_dir=str(d / 'espeak-ng-data')), num_threads=4))
        _tts[name] = sherpa_onnx.OfflineTts(cfg)
    return _tts[name]


def speak_text(t):
    t = t.replace('…', ',').replace("'ne", 'ne').replace("'s", 's')
    return t.lower().capitalize() if t.isupper() else t


def voice_line(who, text, feeling, tmp, idx, say=None):
    model, sid, pitch, speed = VOICES[who]
    if model.startswith('thorsten_emotional') and feeling in EMO_SID:
        sid = EMO_SID[feeling]
    if feeling == 'muede': speed *= 0.95
    if feeling == 'trocken': speed *= 0.9
    if feeling == 'boese': speed *= 0.8
    eng = tts_engine(model)
    audio = eng.generate(speak_text(say or text), sid=sid, speed=speed)
    raw = tmp / f'v{idx}_raw.wav'
    with wave.open(str(raw), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(audio.sample_rate)
        w.writeframes((np.clip(np.array(audio.samples), -1, 1) * 32767).astype(np.int16).tobytes())
    fx = []
    p = pitch - (3 if feeling == 'boese' else 0)
    if p:
        fx.append(f'rubberband=pitch={2 ** (p / 12):.4f}')
    if feeling == 'boese':
        fx.append('aecho=0.8:0.6:70|140:0.35|0.2')
    if feeling == 'weinend':
        fx.append('vibrato=f=6:d=0.18')
    if feeling == 'schreien':
        fx.append('volume=1.5,acrusher=bits=10:mix=0.25')
    fx.append('silenceremove=start_periods=1:start_threshold=-45dB')
    fx.append('areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse')
    out = tmp / f'v{idx}.wav'
    run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', ','.join(fx), '-ar', str(SR), '-ac', '1', out])
    a = read_wav(out)
    return a / (np.abs(a).max() + 1e-9) * (0.9 if feeling == 'schreien' else 0.75 if feeling != 'fluestern' else 0.55)


# ---------- Soundeffekte (selbst synthetisiert) ----------
def env(n, a=0.01, r=0.3):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / r)


def sfx(name, tmp):
    rng = np.random.default_rng(len(name))
    if name == 'boom':
        n = int(1.6 * SR); t = np.arange(n) / SR
        f = 38 + 60 * np.exp(-t * 9)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
        s = np.tanh(s * 3) * 0.9
        s[:300] += rng.normal(0, .5, 300) * np.linspace(1, 0, 300)
        return s
    if name == 'bruh':
        a = voice_line('FEUER', 'Bruh.', 'muede', tmp, 'bruh')
        b = tmp / 'bruh_in.wav'; write_wav(b, a); o = tmp / 'bruh.wav'
        run(['ffmpeg', '-v', 'error', '-y', '-i', b, '-af', 'rubberband=pitch=0.7', o])
        return read_wav(o) * 0.9
    if name in ('episch', 'engel'):
        n = int((5.5 if name == 'episch' else 3.0) * SR); t = np.arange(n) / SR
        notes = [146.8, 174.6, 220.0, 293.7] if name == 'episch' else [523.3, 659.3, 784.0, 1046.5]
        s = sum(np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * 5 * t) * .3) + .5 * np.sin(4 * np.pi * f * t) for f in notes)
        s *= np.minimum(1, t / 1.2) * np.minimum(1, (t[-1] - t) / 1.0)
        if name == 'episch':
            for k in range(0, n, int(SR * 0.9)):
                m = min(n - k, int(SR * .5)); s[k:k + m] += 2.5 * np.sin(2 * np.pi * 55 * np.arange(m) / SR) * env(m, .005, .15)
        return s / np.abs(s).max() * (0.35 if name == 'episch' else 0.3)
    if name == 'ding':
        n = int(1.2 * SR); t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 1318 * t) + .5 * np.sin(2 * np.pi * 2637 * t)) * env(n, .002, .35) * .35
    if name == 'trimmer':
        n = int(2.6 * SR); t = np.arange(n) / SR
        s = np.sign(np.sin(2 * np.pi * 118 * t)) * .5 + rng.normal(0, .25, n)
        return s * np.minimum(1, t / .1) * np.minimum(1, (t[-1] - t) / .2) * .3
    if name in ('zischen', 'wasser', 'feuer'):
        n = int({'zischen': 2.5, 'wasser': 2.4, 'feuer': 3.2}[name] * SR); t = np.arange(n) / SR
        s = rng.normal(0, 1, n)
        k = {'zischen': 3, 'wasser': 12, 'feuer': 40}[name]
        vol = {'zischen': .45, 'wasser': .2, 'feuer': .45}[name]
        s = np.convolve(s, np.ones(k) / k, 'same')
        if name == 'feuer':
            s += np.convolve(rng.normal(0, 1, n), np.ones(400) / 400, 'same') * 6
            s *= 1 + 0.6 * np.sin(2 * np.pi * 3 * t)
        s *= np.minimum(1, t / .15) * np.minimum(1, (t[-1] - t) / .5)
        return s / np.abs(s).max() * vol
    if name == 'geige':
        notes = [(440, .7), (415.3, .7), (392, .7), (370, 1.4)]
        out = []
        for f, d in notes:
            n = int(d * SR); t = np.arange(n) / SR
            ph = 2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * 5.5 * t)
            s = sum(np.sin(k * ph) / k for k in range(1, 7))
            out.append(s * np.minimum(1, t / .12) * np.minimum(1, (t[-1] - t) / .1))
        s = np.concatenate(out)
        return s / np.abs(s).max() * .28
    raise SystemExit(f'Unbekannter Soundeffekt: {name}')


# ---------- Bilder ----------
ACT_COLORS = ['#c81e1e', '#e3780c', '#2d6e2f', '#7a3d06', '#c81e1e']


def placeholder(scene, path):
    nr = scene['nr']
    col = ACT_COLORS[0 if nr <= 4 else 1 if nr <= 7 else 2 if nr <= 13 else 3 if nr <= 18 else 4]
    im = Image.new('RGB', (W, H), col)
    d = ImageDraw.Draw(im)
    big, mid = ImageFont.truetype(str(FONT), 150), ImageFont.truetype(str(FONT), 58)
    d.text((W / 2, 300), f'SZENE {nr}', font=big, fill='white', anchor='mm')
    d.text((W / 2, 430), 'BILD FEHLT NOCH', font=mid, fill='#ffe3b0', anchor='mm')
    y = 560
    for line in textwrap.wrap(scene['beschreibung'], 26):
        d.text((W / 2, y), line, font=mid, fill='white', anchor='mm'); y += 78
    d.text((W / 2, H - 260), f'bilder/szene_{nr:02d}.png', font=mid, fill='#ffe3b0', anchor='mm')
    im.save(path)


def find_media(folder, nr):
    for ext in ('mp4', 'mov', 'png', 'jpg', 'jpeg', 'webp'):
        p = folder / 'bilder' / f'szene_{nr:02d}.{ext}'
        if p.exists():
            return p
    return None


def motion(kind, n):
    """zoompan-Ausdrücke für Zoom und Position (auf 2x hochskaliertem Bild)."""
    p = f'(on/{n})'
    cx, cy = 'iw/2-(iw/zoom/2)', 'ih/2-(ih/zoom/2)'
    if kind == 'raus':
        return f'1.12-0.10*{p}', cx, cy
    if kind == 'hoch':
        return '1.10', cx, f'(ih-ih/zoom)*(1-{p})'
    if kind == 'rechts':
        return '1.10', f'(iw-iw/zoom)*{p}', cy
    if kind == 'stoss':
        return f'1.0+0.22*(1-exp(-on/4))', cx, cy
    if kind in ('zittern', 'beben'):
        a = 14 if kind == 'zittern' else 30
        return (f'1.10+0.04*{p}', f'{cx}+{a}*sin(on*2.3)', f'{cy}+{a}*cos(on*3.1)')
    return f'1.0+0.08*{p}', cx, cy


def render_segment(scene, media, dur, out, tmp):
    n = max(1, round(dur * FPS))
    enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS)]
    if media is not None and media.suffix in ('.mp4', '.mov'):
        vf = f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},tpad=stop_mode=clone:stop_duration={dur}'
        run(['ffmpeg', '-v', 'error', '-y', '-i', media, '-an', '-vf', vf, '-frames:v', str(n), *enc, out])
        return
    img = media
    if img is None:
        img = tmp / f'ph_{scene["nr"]:02d}.png'
        placeholder(scene, img)
    z, x, y = motion(scene.get('bewegung', 'rein'), n)
    vf = (f'scale={2 * W}:{2 * H}:force_original_aspect_ratio=increase,crop={2 * W}:{2 * H},'
          f"zoompan=z='{z}':x='{x}':y='{y}':d={n}:s={W}x{H}:fps={FPS}")
    run(['ffmpeg', '-v', 'error', '-y', '-i', img, '-vf', vf, '-frames:v', str(n), *enc, out])


# ---------- Untertitel ----------
def ass_time(t):
    t = max(0, t)
    return f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}'


def ass_file(events, overlays, path):
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Anton,118,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,1,0,1,9,4,2,60,60,560,1
Style: Big,Anton,260,&H0000D7FF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,2,0,1,12,5,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = []
    for start, end, text in events:
        words = text.replace('\n', ' ').split()
        chunks = [' '.join(words[i:i + 2]) for i in range(0, len(words), 2)]
        total = sum(len(c) for c in chunks)
        t = start
        for c in chunks:
            d = (end - start) * len(c) / total
            lines.append(f'Dialogue: 0,{ass_time(t)},{ass_time(t + d)},Sub,,0,0,0,,{{\\fscx85\\fscy85\\t(0,90,\\fscx100\\fscy100)}}{c.upper()}')
            t += d
    for start, end, text in overlays:
        lines.append(f'Dialogue: 1,{ass_time(start)},{ass_time(end)},Big,,0,0,0,,{{\\fad(150,0)}}{text}')
    path.write_text(head + '\n'.join(lines) + '\n', encoding='utf-8')


# ---------- Ablauf ----------
def main(folder):
    folder = Path(folder).resolve()
    data = json.loads((folder / 'szenen.json').read_text(encoding='utf-8'))
    VOICES.update({k: tuple(v) for k, v in data.get('stimmen', {}).items()})
    ensure_models()
    tmp = folder / 'out' / 'tmp'
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True)

    LEAD, GAP, TAIL = 0.25, 0.3, 0.45
    timeline, subs, overlays, segs = [], [], [], []
    t0 = 0.0
    missing = []
    for sc in data['szenen']:
        nr = sc['nr']
        clips, cursor, line_starts = [], LEAD, []
        line_ends = []
        for i, z in enumerate(sc['zeilen']):
            cursor += z.get('pause_davor', 0)
            a = voice_line(z['wer'], z['text'], z.get('gefuehl', 'neutral'), tmp, f'{nr}_{i}', z.get('aussprache'))
            line_starts.append(cursor)
            clips.append((cursor, a, z['text']))
            line_ends.append(cursor + len(a) / SR)
            cursor += len(a) / SR + GAP
        dur = max(sc.get('dauer_ohne_text', 2.2), cursor - GAP + TAIL if clips else 0)
        for st, a, text in clips:
            timeline.append((t0 + st, a))
            subs.append((t0 + st, t0 + st + len(a) / SR, text))
        for s in sc.get('sounds', []):
            w = s['wann']
            if w == 'start': at = 0.05
            elif w == 'ende': at = max(0.05, dur - 0.9)
            elif w.startswith('nach'): at = line_ends[int(w[4:]) - 1] + 0.05
            elif w.startswith('zeile'): at = line_starts[int(w[5:]) - 1] + 0.05 if len(line_starts) >= int(w[5:]) else 0.05
            else: at = float(w)
            timeline.append((t0 + at, sfx(s['effekt'], tmp)))
        if sc.get('einblendung'):
            overlays.append((t0 + 0.3, t0 + dur, sc['einblendung']))
        media = find_media(folder, nr)
        if media is None:
            missing.append(nr)
        seg = tmp / f'seg_{nr:02d}.mp4'
        render_segment(sc, media, dur, seg, tmp)
        segs.append(seg)
        t0 += round(dur * FPS) / FPS
        print(f'Szene {nr:2d}: {dur:4.1f} s  {"Bild" if media else "Platzhalter"}', flush=True)

    total = t0
    mix = np.zeros(int(total * SR) + SR)
    for at, a in timeline:
        i = int(at * SR)
        a = a[:len(mix) - i]
        mix[i:i + len(a)] += a
    mix = mix[:int(total * SR)]
    mix = np.tanh(mix * 1.2) / np.tanh(1.2) * 0.95
    write_wav(tmp / 'audio.wav', mix)

    (tmp / 'list.txt').write_text(''.join(f"file '{s}'\n" for s in segs))
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', tmp / 'list.txt', '-c', 'copy', tmp / 'bild.mp4'])
    ass_file(subs, overlays, tmp / 'subs.ass')
    out = folder / 'out' / 'video.mp4'
    run(['ffmpeg', '-v', 'error', '-y', '-i', tmp / 'bild.mp4', '-i', tmp / 'audio.wav',
         '-vf', f"ass={tmp / 'subs.ass'}:fontsdir={FONT.parent}",
         '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
         '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR), '-movflags', '+faststart', '-shortest', out])
    print(f'\nFertig: {out}  ({total:.1f} s)')
    if missing:
        print(f'Platzhalter für Szenen: {", ".join(map(str, missing))}')
    if total < 61:
        print('Achtung: unter 61 Sekunden, für Creator Rewards etwas verlängern.')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else HERE / 'folge1_doener')
