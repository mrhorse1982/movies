#!/usr/bin/env python3
"""Find films in the same TMDB series ("collection") as films in the diary that Carl hasn't watched.

Reads data/site.json and data/images.json (film TMDB ids), writes data/sequels.json for the
"Sequels to watch" page. Each film's collection is cached in data/collections.json, so a re-run
after a workbook update only looks up new films (collection contents are always refreshed).
Usage: TMDB_KEY_FILE=~/.secrets/tmdb_key python3 find_sequels.py
"""
import datetime, json, os, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = open(os.path.expanduser(os.environ.get("TMDB_KEY_FILE", "~/.secrets/tmdb_key"))).read().strip()
D = lambda n: os.path.join(HERE, "data", n)
site = json.load(open(D("site.json"), encoding="utf-8"))
img = json.load(open(D("images.json"), encoding="utf-8"))["films"]
cache = json.load(open(D("collections.json"))) if os.path.exists(D("collections.json")) else {}

def get(path):
    url = "https://api.themoviedb.org/3" + path + "?" + urllib.parse.urlencode({"api_key": KEY})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(2 + attempt * 2)
        except Exception:
            time.sleep(1 + attempt)
    raise SystemExit(f"TMDB lookup failed: {path}")

# Diary films with a TMDB movie id (TV entries are "tv:N" strings and are skipped).
mine = {v["id"]: m for m, v in img.items() if isinstance(v.get("id"), int) and m in site["films"]}
todo = [i for i in mine if str(i) not in cache]
def coll(i):
    c = (get(f"/movie/{i}") or {}).get("belongs_to_collection")
    return str(i), c["id"] if c else 0
with ThreadPoolExecutor(12) as ex:
    cache.update(dict(ex.map(coll, todo)))
json.dump(cache, open(D("collections.json"), "w"), separators=(",", ":"), sort_keys=True)

cids = sorted({c for i, c in cache.items() if c and int(i) in mine})
with ThreadPoolExecutor(12) as ex:
    colls = dict(zip(cids, ex.map(lambda c: get(f"/collection/{c}"), cids)))

today = datetime.date.today().isoformat()
series = []
for cid, c in colls.items():
    if not c: continue
    parts = sorted((p for p in c.get("parts", []) if p.get("release_date")), key=lambda p: p["release_date"])
    seen = [mine[p["id"]] for p in parts if p["id"] in mine]
    if not seen: continue
    first = min(p["release_date"] for p in parts if p["id"] in mine)
    order, missing = [], []
    for p in parts:
        if p["id"] in mine:
            order.append(mine[p["id"]]); continue
        miss = {"id": p["id"], "t": p["title"], "d": p["release_date"], "p": p.get("poster_path"),
                "pre": p["release_date"] < first, "up": p["release_date"] > today}
        missing.append(miss); order.append(len(missing) - 1)
    if missing:
        name = c["name"]
        for suf in (" Collection", " collection"):
            name = name.removesuffix(suf)
        series.append({"n": name, "c": cid, "o": order, "m": missing})
series.sort(key=lambda s: s["n"].lower())
# Franchises where no film belongs to a TMDB series, so the site can't say whether they're complete.
in_series = {m for i, m in mine.items() if cache.get(str(i))}
nolist = [n for n, ids in site["franchises"].items() if not in_series & set(ids)]
json.dump({"built": today, "nolist": nolist, "series": series}, open(D("sequels.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
rel = sum(1 for s in series for m in s["m"] if not m["up"])
print(f"{len(series)} series, {rel} released films not seen, {sum(len(s['m']) for s in series) - rel} upcoming")
