#!/usr/bin/env python3
"""Look up TMDB running time and genres for every film in data/images.json (which holds each film's TMDB id).

Writes data/details.json: {"M000001": {"rt": 98, "g": ["Comedy", "Action"]}, ...}. No API key is stored.
Films already in details.json are skipped, so re-running after a workbook update only looks up new films.
build.py merges the result into site.json (films "rt" and "g").
Usage: TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_details.py
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = open(os.path.expanduser(os.environ.get("TMDB_KEY_FILE", "~/.secrets/tmdb_key"))).read().strip()
site = json.load(open(os.path.join(HERE, "data", "site.json"), encoding="utf-8"))
images = json.load(open(os.path.join(HERE, "data", "images.json"), encoding="utf-8"))["films"]
OUT = os.path.join(HERE, "data", "details.json")
out = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {}

# Titles that fetch_images.py maps to a TV series ("tv:N" overrides), read from its source.
TV_IDS = {m: int(n) for m, n in re.findall(r'"(M\d+)":\s*"tv:(\d+)"', open(os.path.join(HERE, "fetch_images.py")).read())}
BLACK_MIRROR = 42009
# Running times TMDB gets wrong for how they appear in the diary (minutes)
RUNTIME = {
    "M002273": 2, "M002275": 2, "M002276": 2, "M002277": 1,  # Grindhouse fake trailers (TMDB id is the whole Grindhouse film)
    "M003499": 43,  # A Very Brassic Christmas: one special, not the whole Brassic series
}
# TV genre names folded into the film ones
GENRE = {"Sci-Fi & Fantasy": "Science Fiction", "War & Politics": "War", "Action & Adventure": "Action"}
genres = lambda det: [GENRE.get(g["name"], g["name"]) for g in det.get("genres", [])]

def get(path, **params):
    params["api_key"] = KEY
    url = "https://api.themoviedb.org/3" + path + "?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(2 + attempt * 2); continue
            if e.code == 404: return None
            time.sleep(1)
        except Exception:
            time.sleep(1 + attempt)
    return None

def norm(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

BM = {}
def black_mirror(ep):
    if not BM:
        for se in (get(f"/tv/{BLACK_MIRROR}") or {}).get("seasons", []):
            d = get(f"/tv/{BLACK_MIRROR}/season/{se['season_number']}") or {}
            for e in d.get("episodes", []):
                BM[norm(e["name"])] = e.get("runtime")
    return BM.get(norm(ep))

def tv_runtime(det):
    """A series or mini-series logged once in the diary: total running time of all its episodes (specials left out)."""
    total = 0
    for se in det.get("seasons", []):
        if se.get("season_number"):
            sd = get(f"/tv/{det['id']}/season/{se['season_number']}") or {}
            total += sum(e.get("runtime") or 0 for e in sd.get("episodes", []))
    if total: return total
    per = (det.get("episode_run_time") or [None])[0] or (det.get("last_episode_to_air") or {}).get("runtime")
    return per and per * (det.get("number_of_episodes") or 1)

def do(mid):
    f, im = site["films"][mid], images.get(mid) or {}
    tid = im.get("id")
    if not tid: return mid, None
    if tid == BLACK_MIRROR or mid in TV_IDS:
        det = get(f"/tv/{tid}") or {}
        rt = black_mirror(f["t"].split(": ", 1)[-1]) if tid == BLACK_MIRROR else tv_runtime(det)
        return mid, {"rt": RUNTIME.get(mid, rt), "g": genres(det), "tv": 1}
    det = get(f"/movie/{tid}")
    ry = (det or {}).get("release_date", "")[:4]
    if not det or (ry.isdigit() and im.get("ry", "").isdigit() and abs(int(ry) - int(im["ry"])) > 2):
        tv = get(f"/tv/{tid}")  # fetch_images.py fell back to a TV search for this title
        if tv and norm(tv.get("name")) == norm(f["t"]):
            return mid, {"rt": RUNTIME.get(mid, tv_runtime(tv)), "g": genres(tv), "tv": 1}
        if not det: return mid, None
    return mid, {"rt": RUNTIME.get(mid, det.get("runtime") or None), "g": genres(det)}

todo = [m for m in site["films"] if m not in out]
print("films to look up:", len(todo), file=sys.stderr)
if any(site["films"][m]["t"].startswith("Black Mirror: ") for m in todo): black_mirror("")
done = 0
with ThreadPoolExecutor(12) as ex:
    for mid, d in ex.map(do, todo):
        done += 1
        if done % 250 == 0: print(done, file=sys.stderr)
        if d: out[mid] = {k: v for k, v in d.items() if v not in (None, [])}
json.dump(dict(sorted(out.items())), open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("films with running time:", sum(1 for v in out.values() if v.get("rt")), "of", len(site["films"]), file=sys.stderr)
