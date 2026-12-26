#!/usr/bin/env python3
"""Build data/site.json (and core.json + more.json, the same data packed for the browser) for the film-stats site from Movies_Top_20.xlsx.

Usage: python3 build.py path/to/Movies_Top_20.xlsx
"""
import datetime as dt, json, re, sys, os
import openpyxl
from split_data import write_split

SRC = sys.argv[1] if len(sys.argv) > 1 else "Movies_Top_20.xlsx"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "site.json")
MONTHS = {m: i for i, m in enumerate(["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"], 1)}

wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
def rows(name, start=2):
    return wb[name].iter_rows(min_row=start, values_only=True)
def d(v):
    return v.strftime("%Y-%m-%d") if isinstance(v, (dt.date, dt.datetime)) else None
def num(v):
    return v if isinstance(v, (int, float)) else None
def clean(n):
    return re.sub(r"\s*†\s*$", "", str(n)).strip()

def find_born(text):
    m = re.search(r"[Bb]orn:?\s+(?:on\s+)?(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})", text)
    if m and m.group(2).lower() in MONTHS:
        return "%s-%02d-%02d" % (m.group(3), MONTHS[m.group(2).lower()], int(m.group(1)))
    m = re.search(r"[Bb]orn:?\s+(?:on\s+)?([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})", text)
    if m and m.group(1).lower() in MONTHS:
        return "%s-%02d-%02d" % (m.group(3), MONTHS[m.group(1).lower()], int(m.group(2)))
    m = re.search(r"\(born (\d{4})\)|[Bb]orn (?:in )?(\d{4})\b", text)
    if m:
        return m.group(1) or m.group(2)
    return None

# Films
films = {}
for r in rows("Movie Registry"):
    if r[0] and str(r[0]).startswith("M"):
        films[r[0]] = {"t": str(r[1]), "y": r[2], "dir": [], "cast": [], "v": []}
        if len(r) > 5 and r[5] == "Yes":
            films[r[0]]["cin"] = 1  # Movie Registry "Seen in Cinema"

# People
people = {}
for r in rows("Person Registry"):
    if r[0] and str(r[0]).startswith("P") and r[1]:
        people[r[0]] = {"n": str(r[1])}
        born = r[7] if len(r) > 7 else None  # "Born" column: a date, or text for a year alone / before 1900
        if born: people[r[0]]["b"] = d(born) or str(born)

# Diary
diary = []
ident = list(rows("Diary Identity"))
for i, r in enumerate(rows("Diary Data")):
    if not r[1]:
        continue
    mid = ident[i][1] if i < len(ident) else None
    dirs = [p.strip() for p in str(ident[i][2] or "").split(";") if p.strip()] if i < len(ident) else []
    e = {"d": d(r[7]) or d(r[0]), "m": mid, "r": num(r[4]), "rw": 1 if r[5] == "Yes" else 0, "u": r[3]}
    if "cinema" in str(r[6] or "").lower():
        e["c"] = 1  # the cinema viewing itself (Diary Data tag)
    diary.append(e)
    if mid in films:
        f = films[mid]
        f["v"].append(len(diary) - 1)
        for p in dirs:
            if p not in f["dir"]:
                f["dir"].append(p)
        if r[3] and "letterboxd.com/film/" in str(r[3]):
            f["lb"] = r[3]
        elif r[3] and "lb" not in f:
            f["lb"] = r[3]
diary.sort(key=lambda e: e["d"] or "")

# Cast
for r in rows("Movie Cast"):
    mid, pid = r[13], r[14]
    if mid in films and pid in people:
        films[mid]["cast"].append([r[2] if isinstance(r[2], int) else 999, pid, r[4] or ""])
for f in films.values():
    f["cast"].sort(key=lambda c: c[0])
    f["cast"] = [[c[1], c[2]] for c in f["cast"]]

# Deceased actors (keyed by Person ID)
dead = {}
hdr = None
for r in rows("Deceased Actors", 1):
    if r[0] == "Performer":
        hdr = True; continue
    if hdr and r[0] and r[15] and str(r[15]).startswith("P"):
        text = " ".join(str(x) for x in r[9:15] if x)
        born = d(r[17]) if len(r) > 17 else None
        dead[r[15]] = {"died": d(r[1]), "age": num(r[2]), "born": born or find_born(text), "src": r[9]}

# Deceased directors (match by name to people credited as director)
dir_ids_by_name = {}
for f in films.values():
    for p in f["dir"]:
        if p in people:
            dir_ids_by_name.setdefault(people[p]["n"].lower(), set()).add(p)
hdr = None
for r in rows("Deceased Directors", 1):
    if r[0] == "Director":
        hdr = True; continue
    if hdr and r[0]:
        name = clean(r[0]).lower()
        text = " ".join(str(x) for x in r[9:12] if x)
        dborn = d(r[13]) if len(r) > 13 else None
        for pid in dir_ids_by_name.get(name, []):
            info = dead.get(pid, {})
            dead[pid] = {"died": info.get("died") or d(r[1]), "age": info.get("age") or num(r[2]),
                         "born": info.get("born") or dborn or find_born(text), "src": info.get("src") or r[11]}
# Causes of death from the Deceased Actor Analysis lists (100+ and 30-and-below)
name_to_pid = {}
for pid in dead:
    if pid in people:
        name_to_pid.setdefault(people[pid]["n"].lower(), pid)
causes = {}
for r in rows("Deceased Actor Analysis", 1):
    r = list(r) + [None] * 10
    for c in range(len(r) - 4):
        if isinstance(r[c], str) and r[c].endswith("†") and isinstance(r[c + 1], (int, float)) and isinstance(r[c + 3], str):
            pid = name_to_pid.get(clean(r[c]).lower())
            if pid:
                causes[pid] = r[c + 3]
            break
# Birth dates from fetch_births.py: used for anyone the workbook has no date for yet, and to spot living people TMDB
# lists as dead ("bx": the site then shows no current age)
BIRTHS = os.path.join(os.path.dirname(OUT), "births.json")
if os.path.exists(BIRTHS):
    for pid, v in json.load(open(BIRTHS, encoding="utf-8")).items():
        if pid in people and pid not in dead:
            if v.get("b"): people[pid].setdefault("b", v["b"])
            if v.get("d"): people[pid]["bx"] = 1
for pid, info in dead.items():
    if pid in people:  # one birth date per person: with the death details for the deceased
        b = people[pid].pop("b", None)
        info["born"] = info.get("born") or b
    if pid in causes:
        info["cause"] = causes[pid]
    if pid in people:
        people[pid]["x"] = {k: v for k, v in info.items() if v is not None}

# Franchises
franchises = {}
started = False
for r in rows("Sequels Watched", 1):
    if r[0] == "Franchise" and r[1] == "Series order":
        started = True; continue
    if started and r[0] and r[7] in films:
        franchises.setdefault(str(r[0]), []).append([r[1], r[7]])
franchises = {k: [m for _, m in sorted(v, key=lambda x: (x[0] if isinstance(x[0], (int, float)) else 99))]
              for k, v in sorted(franchises.items(), key=lambda kv: kv[0].lower())}

# Remakes
remakes = []
started = False
for r in rows("Remakes & Reboots", 1):
    if r[0] == "Title" and r[1] == "Relationship":
        started = True; continue
    if started and r[0] and r[12] in films and r[13] in films:
        remakes.append({"rel": r[1], "a": r[12], "b": r[13], "pref": r[11]})

# Drop people with no credits
used = set()
for f in films.values():
    used.update(f["dir"]); used.update(c[0] for c in f["cast"])
people = {k: v for k, v in people.items() if k in used}
# The workbook tells namesakes apart with a label, e.g. "Tom Holland (filmmaker)" or "John Lawrence (1931–1992)".
# Hide it on the site; people stay separate by Person ID.
for p in people.values():
    full, p["n"] = p["n"], re.sub(r"\s*\([^()]*\)\s*$", "", p["n"]) or p["n"]
    if full != p["n"] and p.get("x", {}).get("src"):
        p["x"]["src"] = p["x"]["src"].replace(full, p["n"])  # source notes can quote the labelled name

# TMDB image paths (fetched separately by fetch_images.py; no key stored)
IMG = os.path.join(os.path.dirname(OUT), "images.json")
if os.path.exists(IMG):
    images = json.load(open(IMG, encoding="utf-8"))
    for mid, v in images.get("films", {}).items():
        if mid in films and v.get("p"):
            films[mid]["img"] = v["p"]
        if mid in films and isinstance(v.get("id"), int):
            films[mid]["tm"] = v["id"]  # TMDB id: lets the Oscars pages tell which nominees have been seen
    for pid, path in images.get("people", {}).items():
        if pid in people:
            people[pid]["img"] = path
# Best Picture winners ("bp"), for the goals on the home page. The year check matches oscars.js: TV ids can equal film ids.
OSCARS = os.path.join(os.path.dirname(OUT), "oscars.json")
if os.path.exists(OSCARS):
    osc = json.load(open(OSCARS, encoding="utf-8"))
    best = osc["cats"].index("Best Picture")
    won = [osc["films"][i] for y in osc["years"] for a in y["a"] if a[0] == best and a[2] for i in a[1]]
    won = {f["id"]: int(f["y"]) for f in won if f.get("id")}
    for f in films.values():
        if f.get("tm") in won and abs(int(f["y"]) - won[f["tm"]]) <= 2:
            f["bp"] = 1
# Running time (minutes) and genres from TMDB (fetched separately by fetch_details.py)
DET = os.path.join(os.path.dirname(OUT), "details.json")
if os.path.exists(DET):
    for mid, v in json.load(open(DET, encoding="utf-8")).items():
        if mid in films:
            if v.get("rt"): films[mid]["rt"] = v["rt"]
            if v.get("g"): films[mid]["g"] = v["g"]
# Posters kept in the repo (titles TMDB does not have): img/posters/<Movie ID>.jpg
PDIR = os.path.join(os.path.dirname(os.path.dirname(OUT)), "img", "posters")
if os.path.isdir(PDIR):
    for fn in os.listdir(PDIR):
        mid = os.path.splitext(fn)[0]
        if mid in films:
            films[mid]["img"] = "img/posters/" + fn

# Carl's real cinema tickets, kept by hand: "m" film, "d" date, "time", "cinema", "screen", "seats", "img" photo.
# A film not in the diary has "t" (title) and "y" (year) in place of "m". Never keep barcodes or booking codes: the site is public.
TIX = os.path.join(os.path.dirname(OUT), "tickets.json")
tickets = json.load(open(TIX, encoding="utf-8")) if os.path.exists(TIX) else []
for t in tickets:
    if "m" in t and t["m"] not in films:
        raise SystemExit("tickets.json: unknown film " + t["m"])

site = {"built": dt.date.today().isoformat(), "films": films, "people": people, "diary": diary,
        "franchises": franchises, "remakes": remakes, "tickets": tickets}
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(site, fh, ensure_ascii=False, separators=(",", ":"))
write_split(site, os.path.dirname(OUT))
print("films %d, people %d (deceased %d), diary %d, franchises %d, remakes %d -> %s (%.1f MB)" % (
    len(films), len(people), sum(1 for p in people.values() if "x" in p), len(diary), len(franchises),
    len(remakes), OUT, os.path.getsize(OUT) / 1e6))
