#!/usr/bin/env python3
"""Download royalty-free landscape clips from Pexels into a footage folder for make_video.py.

  python3 fetch_stock.py --out footage/asphalt "night drive city" "smoke dark" "plattenbau night"

The key comes from the environment's network secret for api.pexels.com (the proxy adds it),
or from the PEXELS_API_KEY variable. Pexels license: free to use, no attribution needed.
"""
import argparse, json, os, re, urllib.parse, urllib.request

API = "https://api.pexels.com/videos/search"


def search(query, n, min_sec):
    url = API + "?" + urllib.parse.urlencode({"query": query, "orientation": "landscape",
                                              "size": "medium", "per_page": min(80, n * 3)})
    req = urllib.request.Request(url, headers={"Authorization": os.environ.get("PEXELS_API_KEY", "proxy"),
                                               "User-Agent": "beat-video-tool"})
    with urllib.request.urlopen(req, timeout=30) as r:
        videos = json.load(r)["videos"]
    return [v for v in videos if v["duration"] >= min_sec][:n]


def best_file(video):
    """The 1080p-ish mp4 closest to 1920 px wide."""
    files = [f for f in video["video_files"] if f.get("file_type") == "video/mp4" and f.get("width")]
    return min(files, key=lambda f: abs(f["width"] - 1920)) if files else None


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("queries", nargs="+", help='search terms, e.g. "night drive city"')
    p.add_argument("--out", required=True, help="folder for the clips")
    p.add_argument("--per-query", type=int, default=3)
    p.add_argument("--min-sec", type=float, default=12, help="skip clips shorter than this")
    a = p.parse_args()
    os.makedirs(a.out, exist_ok=True)
    for q in a.queries:
        for v in search(q, a.per_query, a.min_sec):
            f = best_file(v)
            if not f:
                continue
            path = os.path.join(a.out, f"{re.sub(r'[^a-z0-9]+', '-', q.lower())}-{v['id']}.mp4")
            if not os.path.exists(path):
                urllib.request.urlretrieve(f["link"], path)
            print(f"{path}  {f['width']}x{f['height']}  {v['duration']}s  by {v['user']['name']}")


if __name__ == "__main__":
    main()
