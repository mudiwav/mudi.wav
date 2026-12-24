---
name: type-beat-video
description: Turn mudi.wav beats into finished 16:9 YouTube type-beat videos (beat-synced scenes, bold text, BPM and key, YouTube title/description/tags). Use when the user uploads beats or asks for a type-beat video, artist suggestions for a beat, or a YouTube title for a beat.
---

# Type-beat video agent (mudi.wav)

The user is a German hip-hop producer. Talk to them in German, casual ("du").
Goal per beat: a finished MP4 that looks like an upload from a well-known German rap producer channel,
plus a ready-to-paste YouTube title, description and tags.

## 1. Beats

- Uploaded beats land under `/mnt/user-data/uploads/*/` or `/root/.claude/uploads/*/`.
- File names carry the producer's own BPM and key, e.g. `#12 (D 94BPM).wav`, `21_106BPM_D_MINOR.wav`.
  `make_video.py` reads them; they beat the automatic detection (librosa often reads ~1.3x the tempo on these beats).
  Without "MINOR"/"MAJOR" in the name, only major/minor is detected. If a name has no BPM, ask or check the detection.
- Ignore voice tags in the beat; they are part of the audio and stay as they are.

## 2. Artists and title

- Ask which direction the beats go (e.g. Deutschrap street, cloud, drill, boom bap) and for 2-3 reference artists,
  unless the user already gave them. Suggest artists in that lane that fit tempo, key and energy; 1-2 names per beat.
- If the user has not named the beat, propose a short, punchy one-word name (German or English).
- Title format: `Artist A x Artist B Type Beat - "Name" | prod. mudi.wav`. Add `[FREE]` only if the user says beats are free.

## 3. Footage — rules

Only footage the user may publish: their own recordings, footage they licensed or have written permission for
(e.g. from a video shoot with an artist), or royalty-free stock (Pexels/Pixabay).
Never download or cut clips from other artists' music videos or other YouTube videos, however short the scenes:
Content ID matches them, the upload gets claimed or blocked, and repeated strikes can cost the channel.
If the user asks for that, say no briefly, explain the channel risk once, and offer the allowed options.
Without footage, `make_video.py` renders a dark visualizer background. The user does not want that look:
they want real, sharp footage behind the text. Ask for footage before rendering a batch without it.

Stock footage: `python3 fetch_stock.py --out footage/<name> "night drive city" "smoke dark" "plattenbau night"`
downloads ~1080p landscape clips (>= 12 s) from Pexels. Pick 3-5 search terms that match the beat's mood
(dark/aggressive: night city, cars, smoke, rain, neon, concrete; chill: sunset drive, rooftop, ocean).
No key needed: the user can download clips on pexels.com in the browser and upload them in the chat (preferred; they
did not want to set up a key). For the script, the key is a network secret for api.pexels.com, header `Authorization`, no prefix. A 401 means it is not set yet:
the user adds it in the environment's settings (environment menu in the session title bar, Edit, Network secrets).

## 4. Render

```
pip install -q librosa soundfile   # if missing
python3 make_video.py --beat "<beat.wav>" --clips <footage folder> --title "<Name>" \
    --artists "Artist A x Artist B" --out out/<name>.mp4
```

- `--plain`: still text on black, no footage or animation; renders in under a minute (use when there is no footage yet).
- The title stands still (no beat pulse); the type-beat line goes only into the YouTube title, not the video.
- The scenes with the most movement are picked from the clips automatically.
- With footage: 6 scenes of 1 bar each (about 15 s in total, `--scenes`, `--scene-sec`) loop over the whole beat,
  cut on the bar lines, text still in the middle. Black bars in clips are removed automatically.
- Use only footage the user sent or agreed to; do not swap in other film material unasked.
- `--preview 20` renders only 20 s: use it to check the look before a full render (a full beat takes several minutes).
- Check two frames (`ffmpeg -ss 3 -i out.mp4 -frames:v 1 f.png`, intro and mid-beat) before sending.
- Next to every video a `.txt` holds title, description and tags.

## 5. Deliver

Send the MP4 and the `.txt` with SendUserFile. Keep `out/` out of git (it is in `.gitignore`).
Summarize per beat in one line: name, artists, BPM, key.
