#!/usr/bin/env python3
"""Look up TMDB poster and profile image paths for every film and person in data/site.json.

Writes data/images.json (image paths only; no API key). Already-matched films are skipped,
so re-running after a workbook update only looks up new films.
Usage: TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_images.py
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = open(os.path.expanduser(os.environ.get("TMDB_KEY_FILE", "~/.secrets/tmdb_key"))).read().strip()
site = json.load(open(os.path.join(HERE, "data", "site.json"), encoding="utf-8"))
OUT = os.path.join(HERE, "data", "images.json")
img = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {"films": {}, "people": {}}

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
    s = re.sub(r"['\u2018\u2019\u02bc`]", "", str(s))  # O’Hara (workbook) == O'Hara (TMDB)
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def find_movie(title, year):
    tries = [dict(query=title, primary_release_year=year), dict(query=title, year=year),
             dict(query=title, primary_release_year=(year or 0) - 1), dict(query=title, primary_release_year=(year or 0) + 1), dict(query=title)]
    def near(m):
        ry = (m.get("release_date") or "")[:4]
        return ry.isdigit() and year and abs(int(ry) - int(year)) <= 2
    def exact(m):
        return norm(m.get("title")) == norm(title) or norm(m.get("original_title")) == norm(title)
    results = []
    # Pass 1: exact title match within 2 years, from any search; most-voted wins
    for p in tries:
        res = get("/search/movie", **p)
        rs = (res or {}).get("results") or []
        results.append((p, rs))
    seen = {m["id"]: m for p, rs in results for m in rs if exact(m) and near(m)}
    if seen:
        return sorted(seen.values(), key=lambda m: (not m.get("poster_path"), -(m.get("vote_count") or 0)))[0]
    # Pass 2: best fuzzy result (old behaviour)
    for p, rs in results:
        if rs:
            ranked = sorted(rs, key=lambda m: (not near(m), not m.get("poster_path")))
            if "year" in p or "primary_release_year" in p or near(ranked[0]):
                return ranked[0]
    return None

# Hand-checked TMDB ids for titles the search gets wrong ("tv:N" = TV series; None = no poster)
OVERRIDES = {
    "M001713": 595931,      # The Climb (2019)
    "M001996": 381288,      # Split (2016)
    "M002402": "tv:19614",  # It (1990 mini-series)
    "M002625": "tv:87739",  # The Queen's Gambit
    "M002677": "tv:235345", # Beckham
    "M003270": "tv:87104",  # Years and Years
    "M003304": "tv:249042", # Adolescence
    "M003596": "tv:285322", # Below
    "M003527": "tv:320472", # Kylie
    "M002105": "tv:197564", # Gazza
    "M002273": 285923,      # Machete (Grindhouse fake trailer) -> Grindhouse poster
    "M002276": 285923,      # Thanksgiving (Grindhouse fake trailer) -> Grindhouse poster
    "M002277": 285923,      # Don't (Grindhouse fake trailer) -> Grindhouse poster
    "M002275": 285923,      # Werewolf Women of the S.S. (Grindhouse fake trailer) -> Grindhouse poster
    "M001993": 765245,      # Swan Song (2021, Benjamin Cleary)
    "M002556": 794602,      # Swan Song (2021, Todd Stephens)
    "M003351": 1211472,     # September 5 (title became a date in the workbook)
    "M003499": "tv:92621",  # A Very Brassic Christmas -> Brassic
}

BM = {}  # Black Mirror episode name -> (season poster, season air year)
def black_mirror(ep):
    if not BM:
        sid = 42009
        for se in (get(f"/tv/{sid}") or {}).get("seasons", []):
            d = get(f"/tv/{sid}/season/{se['season_number']}") or {}
            for e in d.get("episodes", []):
                BM[norm(e["name"])] = (se.get("poster_path") or d.get("poster_path"), (d.get("air_date") or "")[:4])
    return BM.get(norm(ep))

def find_tv(title, year):
    res = get("/search/tv", query=title) or {}
    for m in res.get("results", []):
        ry = (m.get("first_air_date") or "")[:4]
        if norm(m.get("name")) == norm(title) and m.get("poster_path") and ry.isdigit() and year and abs(int(ry) - int(year)) <= 2:
            return m
    return None

def do_film(item):
    mid, f = item
    if mid in OVERRIDES:
        v = OVERRIDES[mid]
        if v is None: return mid, None, None
        kind, i = ("tv", v[3:]) if isinstance(v, str) else ("movie", v)
        det = get(f"/{kind}/{i}", append_to_response="credits")
        if det and kind == "tv": det["release_date"] = det.get("first_air_date")
        return mid, det, det
    if f["t"].startswith("Black Mirror: "):
        hit = black_mirror(f["t"][len("Black Mirror: "):])
        if hit and hit[0]:
            return mid, {"id": 42009, "poster_path": hit[0], "release_date": hit[1]}, None
    m = find_movie(f["t"], f["y"])
    if not m:
        tv = find_tv(f["t"], f["y"])
        if not tv: return mid, None, None
        det = get(f"/tv/{tv['id']}", append_to_response="credits")
        if det: det["release_date"] = det.get("first_air_date")
        return mid, det or tv, det
    det = get(f"/movie/{m['id']}", append_to_response="credits")
    return mid, m, det

def ok(mid):
    v = img["films"].get(mid)
    if v is None: return False
    ry, y = v.get("ry"), site["films"][mid]["y"]
    return bool(v.get("p")) and ry and ry.isdigit() and abs(int(ry) - int(y)) <= 2
def wrong_override(mid):
    v = OVERRIDES.get(mid, False)
    return v is not False and str(img["films"][mid].get("id")) != str(v if v is None or isinstance(v, int) else v[3:])
for mid in [m for m in img["films"] if m in site["films"] and (not ok(m) or wrong_override(m))]:
    del img["films"][mid]
todo = [(mid, f) for mid, f in site["films"].items() if mid not in img["films"]]
print("films to look up:", len(todo), file=sys.stderr)
done = 0
with ThreadPoolExecutor(12) as ex:
    for mid, m, det in ex.map(do_film, todo):
        done += 1
        if done % 200 == 0: print(done, file=sys.stderr)
        if not m:
            img["films"][mid] = {}
            continue
        f = site["films"][mid]
        img["films"][mid] = {"id": m["id"], "p": (det or m).get("poster_path"), "ry": ((det or m).get("release_date") or "")[:4]}
        credits = (det or {}).get("credits") or {}
        names = {}
        for c in credits.get("cast", []) + [c for c in credits.get("crew", []) if c.get("job") == "Director"]:
            if c.get("profile_path"): names.setdefault(norm(c["name"]), c["profile_path"])
        for pid in [c[0] for c in f["cast"]] + f["dir"]:
            p = site["people"].get(pid)
            if p and pid not in img["people"] and norm(p["n"]) in names:
                img["people"][pid] = names[norm(p["n"])]
json.dump(img, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
print("films with poster: %d/%d, people with photo: %d/%d" % (
    sum(1 for v in img["films"].values() if v.get("p")), len(site["films"]), len(img["people"]), len(site["people"])), file=sys.stderr)
