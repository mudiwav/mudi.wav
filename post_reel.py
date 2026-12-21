#!/usr/bin/env python3
"""Pick a random clip from the GitHub release 'clips', avoid recent repeats, post it as an Instagram Reel."""
import json, os, random, subprocess, sys, time
import requests

IG_USER_ID = os.environ["IG_USER_ID"]
IG_TOKEN = os.environ["IG_ACCESS_TOKEN"]
DRY_RUN = os.environ.get("DRY_RUN", "false") == "true"
CAPTION = os.environ.get("CAPTION", "New beat 🔥 #beats #producer #typebeat")
API = "https://graph.instagram.com/v21.0"
STATE = "state/posted.json"
MIN_GAP = 7  # a clip is not reused within the last N posts (or half the library, if smaller)

def sh(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout

def load_state():
    try:
        return json.load(open(STATE))
    except FileNotFoundError:
        return {"history": []}

def main():
    assets = json.loads(sh("gh", "release", "view", "clips", "--json", "assets"))["assets"]
    names = sorted(a["name"] for a in assets if a["name"].lower().endswith((".mp4", ".mov")))
    if not names:
        sys.exit("No videos found in release 'clips'.")

    state = load_state()
    gap = min(MIN_GAP, max(1, len(names) // 2))
    recent = set(state["history"][-gap:])
    pool = [n for n in names if n not in recent] or names
    choice = random.choice(pool)
    print(f"Chosen: {choice} (library {len(names)}, excluded {len(recent)})")

    if DRY_RUN:
        print("Dry run: nothing posted.")
        return

    os.makedirs("dl", exist_ok=True)
    sh("gh", "release", "download", "clips", "--pattern", choice, "--dir", "dl", "--clobber")
    path = os.path.join("dl", choice)
    size = os.path.getsize(path)

    # 1) create the container, upload resumable (no public URL needed)
    r = requests.post(f"{API}/{IG_USER_ID}/media", data={
        "media_type": "REELS", "upload_type": "resumable",
        "caption": CAPTION, "access_token": IG_TOKEN})
    r.raise_for_status()
    container = r.json()["id"]

    # 2) upload the file bytes
    with open(path, "rb") as f:
        up = requests.post(f"https://rupload.facebook.com/ig-api-upload/v21.0/{container}",
            headers={"Authorization": f"OAuth {IG_TOKEN}", "offset": "0", "file_size": str(size)},
            data=f)
    up.raise_for_status()

    # 3) wait until Instagram has processed it
    for _ in range(40):
        s = requests.get(f"{API}/{container}", params={"fields": "status_code,status", "access_token": IG_TOKEN}).json()
        print("status:", s)
        if s.get("status_code") == "FINISHED":
            break
        if s.get("status_code") in ("ERROR", "EXPIRED"):
            sys.exit(f"Instagram processing failed: {s}")
        time.sleep(15)
    else:
        sys.exit("Timed out waiting for Instagram to process the video.")

    # 4) publish
    p = requests.post(f"{API}/{IG_USER_ID}/media_publish", data={"creation_id": container, "access_token": IG_TOKEN})
    p.raise_for_status()
    print("Published:", p.json())

    state["history"].append(choice)
    json.dump(state, open(STATE, "w"), indent=1)

main()
