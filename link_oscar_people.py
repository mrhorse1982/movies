#!/usr/bin/env python3
"""Match Oscar nominees to the people on the site, so the Oscars pages can link to them.

A shared name is not enough: a nominee is only linked when TMDB credits them on at least one film that the site
credits to that person. Writes data/oscar_people.json ({IMDb id: Person ID}). Run after each workbook update, once
build.py has written site.json; nominees already linked are kept, so only the rest are looked up.
Usage: TMDB_KEY_FILE=~/.secrets/tmdb_key python3 link_oscar_people.py
"""
import collections, json, os, re, time, unicodedata, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = open(os.path.expanduser(os.environ.get("TMDB_KEY_FILE", "~/.secrets/tmdb_key"))).read().strip()
D = lambda n: os.path.join(HERE, "data", n)
site = json.load(open(D("site.json"), encoding="utf-8"))
oscars = json.load(open(D("oscars.json"), encoding="utf-8"))
links = json.load(open(D("oscar_people.json"))) if os.path.exists(D("oscar_people.json")) else {}

# Same person, checked by hand: on the site only through a TV title or archive footage that TMDB's film credits lack
HAND = {"nm0000541": "P007235", "nm0001369": "P018923", "nm0316795": "P016644", "nm0552326": "P018536"}  # Midler, Hudson, Gibney, George Martin

def get(path, **params):
    url = "https://api.themoviedb.org/3" + path + "?" + urllib.parse.urlencode({"api_key": KEY, **params})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404: return {}
            time.sleep(2 + attempt * 2)
        except Exception:
            time.sleep(1 + attempt)
    raise SystemExit("TMDB lookup failed")

def norm(s):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())

by_name, films = collections.defaultdict(list), collections.defaultdict(set)
for pid, p in site["people"].items():
    by_name[norm(p["n"])].append(pid)
for f in site["films"].values():
    for pid in f["dir"] + [c[0] for c in f["cast"]]:
        films[pid].add(f.get("tm"))

ACTING = {i for i, c in enumerate(oscars["cats"]) if c.startswith(("Actor", "Actress", "Supporting", "Director"))}
top = set()  # acting and directing nominees: worth a look-up even when the Academy spells the name differently
names, nominated = collections.defaultdict(set), collections.defaultdict(set)
for y in oscars["years"]:
    for a in y["a"] + [[None, [], 1, who] for _, who in y["s"]]:
        for who in a[3:]:
            for n, nm in who if isinstance(who, list) else []:
                if nm.startswith("nm"):
                    names[nm].update([norm(n)] if n else []); nominated[nm].update(oscars["films"][i].get("id") for i in a[1])
                    if a[0] in ACTING or not a[1]: top.add(nm)
links = {nm: pid for nm, pid in {**links, **HAND}.items() if nm in names and pid in site["people"]}
todo = [nm for nm, ns in names.items() if nm not in links and (nm in top or any(n in by_name for n in ns))]

def match(nm):
    found = get(f"/find/{nm}", external_source="imdb_id").get("person_results")
    c = get(f"/person/{found[0]['id']}/movie_credits") if found else {}
    mine = {x["id"] for x in c.get("cast", []) + c.get("crew", [])} | nominated[nm]
    cands = {pid for n in names[nm] | {norm(p["name"]) for p in found} for pid in by_name.get(n, [])}
    mine.discard(None)
    if not cands: return nm, None
    best = max(cands, key=lambda pid: (len(films[pid] & mine), pid))
    return nm, best if films[best] & mine else None
with ThreadPoolExecutor(12) as ex:
    done = dict(ex.map(match, todo))
links.update({nm: pid for nm, pid in done.items() if pid})
json.dump(links, open(D("oscar_people.json"), "w"), separators=(",", ":"), sort_keys=True)
no = [nm for nm, pid in done.items() if not pid and any(n in by_name for n in names[nm])]
print(f"{len(links)} nominees linked; {len(no)} share a name with someone on the site but no film, so not linked")
for nm in no: print("  ", nm, "/".join(sorted(names[nm])))
