# mudi.wav – automatic beat poster

A GitHub Action posts one random clip per day as an Instagram Reel.

- **Clips** live as files in the release named `clips` (Releases → clips → drag videos in).
- **Schedule** is in `.github/workflows/daily-post.yml` (daily, 17:00 UTC).
- **Script** `post_reel.py` picks a clip that was not posted recently and publishes it.
- **History** is kept in `state/posted.json`.
- **Secrets** `IG_USER_ID` and `IG_ACCESS_TOKEN` are set under Settings → Secrets and variables → Actions. Never put them in files.

Test without posting: Actions → Daily beat post → Run workflow (dry run = true).
