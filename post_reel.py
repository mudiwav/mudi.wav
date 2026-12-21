#!/usr/bin/env python3
"""Pick a random clip from the release 'clips' and post it to every platform whose secrets are set."""
import json, os, random, subprocess, sys, time
import requests

DRY_RUN = os.environ.get("DRY_RUN", "false") == "true"
STATE = "state/posted.json"
CFG = json.load(open("config.json"))
env = os.environ.get

def sh(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def caption():
    c = random.choice(CFG["captions"])
    tags = list(dict.fromkeys(c.get("hashtags", []) + CFG.get("default_hashtags", [])))
    return c["text"], tags

# ---------- Instagram Reels ----------
def post_instagram(path, text, tags):
    uid, tok = env("IG_USER_ID"), env("IG_ACCESS_TOKEN")
    api = "https://graph.instagram.com/v21.0"
    r = requests.post(f"{api}/{uid}/media", data={"media_type": "REELS", "upload_type": "resumable",
        "caption": text + "\n\n" + " ".join(tags[:30]), "access_token": tok})
    r.raise_for_status(); cid = r.json()["id"]
    with open(path, "rb") as f:
        requests.post(f"https://rupload.facebook.com/ig-api-upload/v21.0/{cid}",
            headers={"Authorization": f"OAuth {tok}", "offset": "0", "file_size": str(os.path.getsize(path))},
            data=f).raise_for_status()
    for _ in range(40):
        s = requests.get(f"{api}/{cid}", params={"fields": "status_code", "access_token": tok}).json()
        if s.get("status_code") == "FINISHED": break
        if s.get("status_code") in ("ERROR", "EXPIRED"): raise RuntimeError(f"Instagram: {s}")
        time.sleep(15)
    else:
        raise RuntimeError("Instagram: timed out")
    requests.post(f"{api}/{uid}/media_publish", data={"creation_id": cid, "access_token": tok}).raise_for_status()

# ---------- YouTube Shorts ----------
def post_youtube(path, text, tags):
    t = requests.post("https://oauth2.googleapis.com/token", data={
        "client_id": env("YT_CLIENT_ID"), "client_secret": env("YT_CLIENT_SECRET"),
        "refresh_token": env("YT_REFRESH_TOKEN"), "grant_type": "refresh_token"})
    t.raise_for_status(); tok = t.json()["access_token"]
    cfg = CFG.get("youtube", {})
    title = (cfg.get("title_prefix", "") + text)[:90] + " #Shorts"
    meta = {"snippet": {"title": title, "description": text + "\n\n" + " ".join(tags) + " #Shorts",
                        "categoryId": "10"},
            "status": {"privacyStatus": cfg.get("privacy", "public"), "selfDeclaredMadeForKids": False}}
    size = os.path.getsize(path)
    init = requests.post("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        headers={"Authorization": f"Bearer {tok}", "X-Upload-Content-Length": str(size),
                 "X-Upload-Content-Type": "video/*"}, json=meta)
    init.raise_for_status()
    with open(path, "rb") as f:
        requests.put(init.headers["Location"], data=f, headers={"Content-Length": str(size)}).raise_for_status()

# ---------- TikTok ----------
def post_tiktok(path, text, tags):
    t = requests.post("https://open.tiktokapis.com/v2/oauth/token/", data={
        "client_key": env("TT_CLIENT_KEY"), "client_secret": env("TT_CLIENT_SECRET"),
        "grant_type": "refresh_token", "refresh_token": env("TT_REFRESH_TOKEN")})
    t.raise_for_status(); tok = t.json()["access_token"]
    size = os.path.getsize(path)
    chunk = size if size <= 64_000_000 else 32_000_000
    count = max(1, size // chunk)
    init = requests.post("https://open.tiktokapis.com/v2/post/publish/video/init/",
        headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json; charset=UTF-8"},
        json={"post_info": {"title": (text + " " + " ".join(tags))[:2200],
                            "privacy_level": CFG.get("tiktok", {}).get("privacy_level", "SELF_ONLY")},
              "source_info": {"source": "FILE_UPLOAD", "video_size": size,
                              "chunk_size": chunk, "total_chunk_count": count}})
    init.raise_for_status(); d = init.json()["data"]
    with open(path, "rb") as f:
        for i in range(count):
            start = i * chunk
            end = size if i == count - 1 else start + chunk
            f.seek(start)
            requests.put(d["upload_url"], data=f.read(end - start), headers={
                "Content-Type": "video/mp4", "Content-Range": f"bytes {start}-{end-1}/{size}"}).raise_for_status()

PLATFORMS = {
    "instagram": (post_instagram, ["IG_USER_ID", "IG_ACCESS_TOKEN"]),
    "youtube": (post_youtube, ["YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"]),
    "tiktok": (post_tiktok, ["TT_CLIENT_KEY", "TT_CLIENT_SECRET", "TT_REFRESH_TOKEN"]),
}

def main():
    assets = json.loads(sh("gh", "release", "view", "clips", "--json", "assets"))["assets"]
    names = sorted(a["name"] for a in assets if a["name"].lower().endswith((".mp4", ".mov")))
    if not names: sys.exit("No videos found in release 'clips'.")
    try: state = json.load(open(STATE))
    except FileNotFoundError: state = {"history": []}
    gap = min(CFG.get("recent_gap", 7), max(1, len(names) // 2))
    pool = [n for n in names if n not in set(state["history"][-gap:])] or names
    choice = random.choice(pool)
    text, tags = caption()
    active = [p for p in CFG["platforms"] if all(env(k) for k in PLATFORMS[p][1])]
    print(f"Clip: {choice} | library {len(names)} | platforms with keys: {active} | caption: {text} {' '.join(tags)}")
    if DRY_RUN or not active:
        print("Nothing posted" + (" (dry run)." if DRY_RUN else ": no platform has its secrets set yet."))
        return
    os.makedirs("dl", exist_ok=True)
    sh("gh", "release", "download", "clips", "--pattern", choice, "--dir", "dl", "--clobber")
    path = os.path.join("dl", choice)
    ok, failed = [], []
    for p in active:
        try:
            PLATFORMS[p][0](path, text, tags); ok.append(p); print("posted:", p)
        except Exception as e:
            failed.append(p); print(f"FAILED {p}: {e}", file=sys.stderr)
    if ok:
        state["history"].append(choice)
        json.dump(state, open(STATE, "w"), indent=1)
    if failed:
        sys.exit(f"Failed platforms: {failed}")

main()
