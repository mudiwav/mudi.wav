# mudi.wav – automatic beat poster

A GitHub Action posts one random clip per day as an Instagram Reel.

- **Clips** live as files in the release named `clips` (Releases → clips → drag videos in).
- **Schedule** is in `.github/workflows/daily-post.yml` (two posts a day, 09:00 and 17:00 UTC).
- **Script** `post_reel.py` picks a clip that was not posted recently and publishes it.
- **History** is kept in `state/posted.json`.
- **Captions and hashtags** are edited in `config.json`.
- **Secrets** (Instagram: `IG_USER_ID`, `IG_ACCESS_TOKEN`; YouTube: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`; TikTok: `TT_CLIENT_KEY`, `TT_CLIENT_SECRET`, `TT_REFRESH_TOKEN`) are set under Settings → Secrets and variables → Actions. Never put them in files.

Test without posting: Actions → Daily beat post → Run workflow (dry run = true).
