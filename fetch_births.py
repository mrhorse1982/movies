#!/usr/bin/env python3
"""Look up birth dates (TMDB) for everyone in data/site.json.

People are matched through the credits of the films they were watched in, not by a name search, so
namesakes are not mixed up. Writes data/births.json: {"P000001": {"id": 38940, "b": "1978-05-16"}, ...}
("id" = TMDB person; "b" missing = TMDB has no date; "d" = TMDB death date). No API key is stored.
TMDB uses 1 January when only the year of birth is known, so those are kept as the year alone ("1964").
Re-running only looks up people who are not in the file yet; --recheck also asks again for people without a date.
Usage: TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_births.py [--recheck]
"""
import collections, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = open(os.path.expanduser(os.environ.get("TMDB_KEY_FILE", "~/.secrets/tmdb_key"))).read().strip()
load = lambda n: json.load(open(os.path.join(HERE, "data", n), encoding="utf-8"))
site, images, details = load("site.json"), load("images.json")["films"], load("details.json")
F, P = site["films"], site["people"]
OUT = os.path.join(HERE, "data", "births.json")
out = load("births.json") if os.path.exists(OUT) else {}

def get(path, **params):
    """JSON from TMDB; None only for a real 404. Any other lasting failure stops the run."""
    params["api_key"] = KEY
    url = "https://api.themoviedb.org/3" + path + "?" + urllib.parse.urlencode(params)
    for attempt in range(8):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception:
            pass
        time.sleep(1 + attempt)
    raise RuntimeError("TMDB lookup failed: " + path)

def norm(s):
    s = re.sub(r"['\u2018\u2019\u02bc`.]", "", str(s))
    for a, b in (("ø", "o"), ("Ø", "O"), ("ł", "l"), ("Ł", "L"), ("ß", "ss"), ("æ", "ae"), ("Æ", "Ae"), ("đ", "d"), ("ð", "d"), ("ı", "i")):
        s = s.replace(a, b)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return re.sub(r"\b([a-z]) (?=[a-z]\b)", r"\1", s)  # J. J. Abrams (workbook) == J.J. Abrams (TMDB)

# People billed on TMDB under a name the match cannot follow (Person ID -> TMDB person id)
OVERRIDES = {
    "P004404": 15758,  # Queen Latifah (Dana Owens on TMDB)
}

def credits(mid):
    """[(TMDB person id, name, original name, character)] for the cast and the directors of a film."""
    tid, res = (images.get(mid) or {}).get("id"), []
    if not tid: return mid, [], []
    if details.get(mid, {}).get("tv") or tid == 42009:
        cast, crew = [], []
        for se in (get(f"/tv/{tid}") or {}).get("seasons", []):
            sd = get(f"/tv/{tid}/season/{se['season_number']}", append_to_response="credits") or {}
            cast += (sd.get("credits") or {}).get("cast", [])
            for e in sd.get("episodes", []):
                if tid == 42009 and norm(e["name"]) != norm(F[mid]["t"].split(": ", 1)[-1]): continue
                cast += e.get("guest_stars", []); crew += e.get("crew", [])
    else:
        c = get(f"/movie/{tid}/credits") or {}
        cast, crew = c.get("cast", []), c.get("crew", [])
    row = lambda c: (c["id"], norm(c["name"]), norm(c.get("original_name")), norm(c.get("character") or ""))
    return mid, [row(c) for c in cast], [row(c) for c in crew if c.get("job") == "Director"]

if __name__ == "__main__":
    todo = {p for p in P if p not in out}
    films = [m for m, f in F.items() if todo & ({c[0] for c in f["cast"]} | set(f["dir"]))]
    print("people to look up: %d, in %d films" % (len(todo), len(films)), file=sys.stderr)
    votes, weak = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    with ThreadPoolExecutor(20) as ex:
        for mid, cast, crew in ex.map(credits, films):
            f = F[mid]
            for people, listed in ((f["cast"], cast), ([[d, ""] for d in f["dir"]], crew)):
                for pid, role in people:
                    if pid not in todo: continue
                    n = norm(P[pid]["n"])
                    ids = {c[0] for c in listed if n in (c[1], c[2])}
                    if len(ids) > 1:  # two people of the same name in one film: tell them apart by role
                        ids = {c[0] for c in listed if n in (c[1], c[2]) and c[3] == norm(role)}
                    if len(ids) == 1: votes[pid][ids.pop()] += 1
                    elif not ids and len(norm(role)) > 3 and not re.search(r"self|archive|narrator|voice|uncredited", norm(role)):
                        # billed under another name: same role and a shared first name or surname
                        ids = {c[0] for c in listed if c[3] == norm(role) and set(c[1].split()) & set(n.split())}
                        if len(ids) == 1: weak[pid][ids.pop()] += 1
    unsure = {}
    for pid in todo:
        if pid in OVERRIDES: out[pid] = {"id": OVERRIDES[pid]}; continue
        v = votes[pid] or weak[pid]
        top = v.most_common(2)
        if not top: continue
        if len(top) > 1 and top[0][1] < 2 * top[1][1]: unsure[pid] = dict(v); continue
        out[pid] = {"id": top[0][0]}
    ask = [p for p in out if p in todo or ("--recheck" in sys.argv and "b" not in out[p])]
    with ThreadPoolExecutor(20) as ex:
        for pid, det in zip(ask, ex.map(lambda p: get(f"/person/{out[p]['id']}"), ask)):
            for k, field in (("b", "birthday"), ("d", "deathday")):
                if (det or {}).get(field): out[pid][k] = re.sub(r"-01-01$", "", det[field])
    json.dump(dict(sorted(out.items())), open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
    print("matched %d of %d people, %d with a birth date; %d not used because the name fits two people: %s" % (
        len(out), len(P), sum("b" in v for v in out.values()), len(unsure),
        ", ".join(f"{p} {P[p]['n']} {v}" for p, v in sorted(unsure.items()))), file=sys.stderr)
