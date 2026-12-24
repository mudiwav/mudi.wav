# mudi.wav – automatic beat poster

A GitHub Action posts one random clip per day as an Instagram Reel.

- **Clips** live as files in the release named `clips` (Releases → clips → drag videos in).
- **Schedule** is in `.github/workflows/daily-post.yml` (two posts a day, 09:00 and 17:00 UTC).
- **Script** `post_reel.py` picks a clip that was not posted recently and publishes it.
- **History** is kept in `state/posted.json`.
- **Captions and hashtags** are edited in `config.json`.
- **Secrets** (Instagram: `IG_USER_ID`, `IG_ACCESS_TOKEN`; YouTube: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`; TikTok: `TT_CLIENT_KEY`, `TT_CLIENT_SECRET`, `TT_REFRESH_TOKEN`) are set under Settings → Secrets and variables → Actions. Never put them in files.

Test without posting: Actions → Daily beat post → Run workflow (dry run = true).

## Beat videos (`make_video.py`)

Builds a 16:9 YouTube video from a beat and a folder of clips: BPM and key are detected, clips are cut every 2 bars on the beat, and title, type-beat line, BPM/key and `prod. mudi.wav` are drawn on top. A `.txt` next to the video holds a suggested YouTube title and description.

```
pip install librosa
python3 make_video.py --beat beat.mp3 --clips footage/ --title "Midnight" \
  --subtitle "Deutschrap Type Beat" --show-bpm --out out/midnight.mp4
```

Use only footage you may use (your own, royalty-free stock, or licensed): clips from artists' music videos get Content ID claims.
