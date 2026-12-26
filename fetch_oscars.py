#!/usr/bin/env python3
"""Build data/oscars.json (every Academy Award nomination that names a film) for the Oscars pages.

Nominations come from https://github.com/DLu/oscar_data (compiled from the Academy's own awards database, BSD licence);
titles, years and posters from TMDB, looked up by IMDb id. Seen / not seen is worked out in the browser from the
TMDB ids build.py puts in site.json ("tm"), so this only needs re-running once a year, after the nominations and again
after the ceremony. Films already looked up are reused.
Usage: TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_oscars.py [oscars.csv]
"""
import csv, datetime, io, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = open(os.path.expanduser(os.environ.get("TMDB_KEY_FILE", "~/.secrets/tmdb_key"))).read().strip()
OUT = os.path.join(HERE, "data", "oscars.json")
SRC = "https://raw.githubusercontent.com/DLu/oscar_data/main/oscars.csv"

# Canonical category -> name shown. The order here is the order on the page.
CATS = [
    ("BEST PICTURE", "Best Picture"), ("UNIQUE AND ARTISTIC PICTURE", "Unique and Artistic Picture"),
    ("DIRECTING", "Director"), ("DIRECTING (Dramatic Picture)", "Director (Drama)"), ("DIRECTING (Comedy Picture)", "Director (Comedy)"),
    ("ACTOR IN A LEADING ROLE", "Actor"), ("ACTRESS IN A LEADING ROLE", "Actress"),
    ("ACTOR IN A SUPPORTING ROLE", "Supporting Actor"), ("ACTRESS IN A SUPPORTING ROLE", "Supporting Actress"),
    ("WRITING (Original Screenplay)", "Original Screenplay"), ("WRITING (Adapted Screenplay)", "Adapted Screenplay"),
    ("WRITING (Original Story)", "Original Story"), ("WRITING (Title Writing)", "Title Writing"),
    ("ANIMATED FEATURE FILM", "Animated Feature"), ("INTERNATIONAL FEATURE FILM", "International Feature"),
    ("DOCUMENTARY (Feature)", "Documentary Feature"), ("CASTING", "Casting"),
    ("CINEMATOGRAPHY", "Cinematography"), ("CINEMATOGRAPHY (Black-and-White)", "Cinematography (B&W)"), ("CINEMATOGRAPHY (Color)", "Cinematography (Colour)"),
    ("FILM EDITING", "Film Editing"),
    ("ART DIRECTION", "Production Design"), ("ART DIRECTION (Black-and-White)", "Production Design (B&W)"), ("ART DIRECTION (Color)", "Production Design (Colour)"),
    ("COSTUME DESIGN", "Costume Design"), ("COSTUME DESIGN (Black-and-White)", "Costume Design (B&W)"), ("COSTUME DESIGN (Color)", "Costume Design (Colour)"),
    ("MAKEUP AND HAIRSTYLING", "Makeup and Hairstyling"), ("VISUAL EFFECTS", "Visual Effects"),
    ("SOUND MIXING", "Sound"), ("SOUND RECORDING", "Sound Recording"), ("SOUND EDITING", "Sound Editing"),
    ("MUSIC (Original Score)", "Original Score"), ("MUSIC (Original Song Score or Adaptation Score)", "Song or Adaptation Score"),
    ("MUSIC (Original Song)", "Original Song"), ("DANCE DIRECTION", "Dance Direction"), ("ASSISTANT DIRECTOR", "Assistant Director"),
    ("SHORT FILM (Animated)", "Animated Short"), ("SHORT FILM (Live Action)", "Live Action Short"), ("DOCUMENTARY (Short Subject)", "Documentary Short"),
    ("SHORT SUBJECT (One-reel)", "Short (One-reel)"), ("SHORT SUBJECT (Two-reel)", "Short (Two-reel)"), ("SHORT SUBJECT (Color)", "Short (Colour)"),
    ("SHORT SUBJECT (Comedy)", "Short (Comedy)"), ("SHORT SUBJECT (Novelty)", "Short (Novelty)"),
    ("SPECIAL", "Special or honorary award"),  # not competitive: shown, but not counted as a nomination or a win
]
# Films whose TMDB entry lacks the IMDb id, matched by hand
HAND = {"tt0046593": 205188, "tt0169446": 114517, "tt0094416": 325180, "tt6386210": 430162, "tt11422728": 776527}
IDX = {k: i for i, (k, _) in enumerate(CATS)}

def fetch(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(2 + attempt * 2)
        except Exception:
            time.sleep(1 + attempt)
    raise SystemExit("Lookup failed")  # no URL here: it can hold the key

raw = open(sys.argv[1], "rb").read() if len(sys.argv) > 1 else fetch(SRC)
rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8")), delimiter="\t"))
films = json.load(open(OUT, encoding="utf-8"))["films"] if os.path.exists(OUT) else {}

CEREMONY = lambda n: 1928 + n if n >= 6 else {1: 1929, 2: 1930, 3: 1930, 4: 1931, 5: 1932}[n]
LABEL = {"IRVING G. THALBERG MEMORIAL AWARD": "Irving G. Thalberg Memorial Award", "JEAN HERSHOLT HUMANITARIAN AWARD": "Jean Hersholt Humanitarian Award",
         "HONORARY AWARD": "Honorary Award", "SPECIAL AWARD": "Special Award"}
years, names = {}, {}
for r in rows:
    n = int(r["Ceremony"])
    y = years.setdefault(n, {"n": n, "y": r["Year"], "h": CEREMONY(n), "a": [], "s": []})
    people, nms = (r["Nominees"] or "").split("|"), (r["NomineeIds"] or "").split("|")
    pairs = [[a, b] for a, b in zip(people if len(people) == len(nms) else [""] * len(nms), nms) if b]
    if not r["FilmId"] and r["CanonicalCategory"] in LABEL and pairs:
        y["s"].append([LABEL[r["CanonicalCategory"]], pairs])  # lifetime-type awards: shown on the person's page only
    if r["Class"] == "SciTech" or not r["FilmId"]:
        continue  # technical awards, and early awards given to a person or studio with no film named
    cat = IDX["SPECIAL" if r["Class"] == "Special" else r["CanonicalCategory"]]
    ids = list(dict.fromkeys(r["FilmId"].split("|")))
    for i, t in zip(r["FilmId"].split("|"), r["Film"].split("|")):
        names.setdefault(i, t)
    # Names as [name, IMDb id] pairs, so link_oscar_people.py can tie them to people on the site
    who = pairs if r["Nominees"] and len(people) == len(nms) else (r["Nominees"] or r["Name"] or "").replace("|", ", ")
    if r["Class"] == "Music" and "Song)" in r["CanonicalCategory"] and r["Detail"]:
        who = "“%s”" % r["Detail"].split("|")[0].strip("“”\"")
    elif r["CanonicalCategory"] == "INTERNATIONAL FEATURE FILM":
        who = r["Name"] or ""
    # Songs show their title, so the writers go in a fifth item
    y["a"].append([cat, ids, 1 if r["Winner"] == "True" else 0, who] + ([pairs] if isinstance(who, str) and "Song)" in r["CanonicalCategory"] else []))
for y in years.values():
    y["a"].sort(key=lambda a: (a[0], -a[2]))

def look(tt):
    if tt in HAND:
        found = [json.loads(fetch(f"https://api.themoviedb.org/3/movie/{HAND[tt]}?" + urllib.parse.urlencode({"api_key": KEY})))]
    else:
        found = None
        q = urllib.parse.urlencode({"api_key": KEY, "external_source": "imdb_id"})
        found = json.loads(fetch(f"https://api.themoviedb.org/3/find/{tt}?{q}") or "{}").get("movie_results")
    if found:
        m = found[0]
        return tt, {"t": m["title"], "y": (m.get("release_date") or "")[:4], "id": m["id"], "p": m.get("poster_path")}
    return tt, {"t": names[tt]}
with ThreadPoolExecutor(12) as ex:
    films.update(ex.map(look, [i for i in names if not films.get(i, {}).get("p")]))
films = {i: {k: v for k, v in films[i].items() if v} for i in names}

json.dump({"built": datetime.date.today().isoformat(), "cats": [n for _, n in CATS], "films": films,
           "years": [years[n] for n in sorted(years, reverse=True)]},
          open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"{len(years)} ceremonies, {len(films)} films, {sum(1 for f in films.values() if 'id' not in f)} not on TMDB, "
      f"{sum(1 for f in films.values() if 'p' not in f)} without a poster -> {os.path.getsize(OUT) / 1e6:.1f} MB")
